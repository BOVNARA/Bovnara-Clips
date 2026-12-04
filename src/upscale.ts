import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fal } from "@fal-ai/client";
import type { PromptPack } from "./schema.js";
import { frameSize } from "./pricing.js";

export type UpscaleTarget = "1080p" | "2k" | "4k";
export type UpscaleTier = "standard" | "pro";

/**
 * ByteDance video upscaler on fal, checked 2026-12-04: $0.0072 per output second at the
 * standard tier; "pro" (large-model restoration) costs 10x. Re-check before big runs.
 */
export const UPSCALE_MODEL = "fal-ai/bytedance-upscaler/upscale/video";
const USD_PER_SECOND: Record<UpscaleTier, number> = { standard: 0.0072, pro: 0.072 };

export function estimateUpscale(seconds: number, tier: UpscaleTier, provider: string): number {
  return provider === "mock" ? 0 : seconds * USD_PER_SECOND[tier];
}

function hasAudio(file: string): boolean {
  const out = execFileSync("ffprobe", [
    "-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", file,
  ]).toString();
  return out.trim().length > 0;
}

/** Copies the source clip's audio onto an upscaled clip that came back silent. */
function keepAudio(source: string, upscaled: string): void {
  if (!hasAudio(source) || hasAudio(upscaled)) return;
  const tmp = `${upscaled}.tmp.mp4`;
  execFileSync("ffmpeg", [
    "-y", "-loglevel", "error", "-i", upscaled, "-i", source,
    "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-shortest", tmp,
  ]);
  fs.renameSync(tmp, upscaled);
}

export interface UpscaleOutcome {
  status: "completed" | "failed";
  file?: string;
  video_url?: string;
  request_id?: string;
  error?: string;
}

export async function upscaleClip(
  pack: PromptPack, source: string, out: string, target: UpscaleTarget, tier: UpscaleTier,
): Promise<UpscaleOutcome> {
  if (pack.provider === "mock") {
    // Free stand-in: a plain resize, so the rest of the pipeline can be tested at $0.
    const { w, h } = frameSize(target, pack.aspect_ratio);
    execFileSync("ffmpeg", [
      "-y", "-loglevel", "error", "-i", source,
      "-vf", `scale=${w}:${h}:flags=lanczos,setsar=1`, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "copy", out,
    ]);
    return { status: "completed", file: out };
  }

  const key = process.env.FAL_KEY;
  if (!key) return { status: "failed", error: "FAL_KEY is not set (.env.local or ~/.supercmo/.env)" };
  fal.config({ credentials: key });
  try {
    const video_url = await fal.storage.upload(new Blob([fs.readFileSync(source)], { type: "video/mp4" }));
    const result = await fal.subscribe(UPSCALE_MODEL, {
      input: {
        video_url,
        target_resolution: target,
        enhancement_tier: tier,
        enhancement_preset: "aigc",
        fidelity: "high",
        target_fps: 24,
      },
      logs: false,
    });
    const url = (result.data as { video?: { url?: string } })?.video?.url;
    if (!url) return { status: "failed", request_id: result.requestId, error: "no video URL in response" };
    const res = await fetch(url);
    if (!res.ok) return { status: "failed", request_id: result.requestId, error: `download failed: HTTP ${res.status}` };
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, Buffer.from(await res.arrayBuffer()));
    keepAudio(source, out);
    return { status: "completed", file: out, video_url: url, request_id: result.requestId };
  } catch (err) {
    return { status: "failed", error: err instanceof Error ? err.message : String(err) };
  }
}

import fs from "node:fs";
import path from "node:path";
import { fal } from "@fal-ai/client";
import type { PromptPack, Shot } from "../schema.js";
import { modelFor, type ShotMedia } from "../media.js";
import type { GenOutcome } from "./index.js";

const MIME: Record<string, string> = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };

/** Uploads a local image to fal storage once per run and returns its URL. */
const uploaded = new Map<string, string>();
async function upload(file: string): Promise<string> {
  const hit = uploaded.get(file);
  if (hit) return hit;
  const type = MIME[path.extname(file).toLowerCase()] ?? "application/octet-stream";
  const url = await fal.storage.upload(new Blob([fs.readFileSync(file)], { type }));
  uploaded.set(file, url);
  return url;
}

export async function generateFal(pack: PromptPack, shot: Shot, prompt: string, media: ShotMedia): Promise<GenOutcome> {
  const key = process.env.FAL_KEY;
  if (!key) return { status: "failed", error: "FAL_KEY is not set (.env.local or ~/.supercmo/.env)" };
  fal.config({ credentials: key });

  const base = {
    prompt,
    duration: String(shot.duration),
    resolution: pack.resolution,
    generate_audio: pack.generate_audio,
  };

  try {
    let input: Record<string, unknown>;
    if (media.mode === "image") {
      // Image-to-video takes its frame shape from the image itself.
      input = { ...base, image_url: await upload(media.startImage!) };
    } else if (media.mode === "reference") {
      const image_urls = [];
      for (const r of media.refs) image_urls.push(await upload(r.file));
      input = { ...base, aspect_ratio: pack.aspect_ratio, image_urls };
    } else {
      input = { ...base, aspect_ratio: pack.aspect_ratio };
    }

    const result = await fal.subscribe(modelFor(pack, media.mode), { input, logs: false });
    const data = result.data as { video?: { url?: string } };
    const url = data?.video?.url;
    if (!url) return { status: "failed", request_id: result.requestId, error: "no video URL in response" };
    return { status: "completed", request_id: result.requestId, video_url: url };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const moderated = /nsfw|moderat|content policy|safety/i.test(msg);
    return { status: moderated ? "moderated" : "failed", error: msg };
  }
}

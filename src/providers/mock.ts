import { execFileSync } from "node:child_process";
import path from "node:path";
import type { PromptPack, Shot } from "../schema.js";
import { frameSize } from "../pricing.js";
import type { GenOutcome } from "./index.js";

/**
 * Free stand-in for a video model: renders a labelled test pattern with ffmpeg.
 * Use it to test a project's whole pipeline (generate, review, stitch) at $0.
 */
export async function generateMock(pack: PromptPack, shot: Shot, _prompt: string, outDir: string): Promise<GenOutcome> {
  const { w, h } = frameSize(pack.resolution, pack.aspect_ratio);
  const file = path.join(outDir, `${shot.id}.mock.mp4`);
  const label = `${shot.id}  ${shot.duration}s`.replace(/[:'\\]/g, " ");
  execFileSync("ffmpeg", [
    "-y", "-loglevel", "error",
    "-f", "lavfi", "-i", `testsrc2=size=${w}x${h}:rate=24:duration=${shot.duration}`,
    "-f", "lavfi", "-i", `sine=frequency=440:duration=${shot.duration}`,
    "-vf", `drawtext=text='${label}':fontsize=${Math.round(Math.min(w, h) / 14)}:fontcolor=white:box=1:boxcolor=black@0.6:x=(w-text_w)/2:y=(h-text_h)/2`,
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", file,
  ]);
  return { status: "completed", request_id: `mock-${shot.id}`, video_url: file };
}

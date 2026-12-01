import { execFileSync } from "node:child_process";
import path from "node:path";
import type { PromptPack, Shot } from "../schema.js";
import { frameSize } from "../pricing.js";
import type { ShotMedia } from "../media.js";
import type { GenOutcome } from "./index.js";

/**
 * Free stand-in for a video model, rendered with ffmpeg:
 * - text mode: a labelled test pattern
 * - image mode: a slow zoom on the start image
 * - reference mode: the test pattern with the first reference image inset
 * Use it to test a project's whole pipeline (generate, review, stitch) at $0.
 */
export async function generateMock(
  pack: PromptPack, shot: Shot, _prompt: string, media: ShotMedia, outDir: string,
): Promise<GenOutcome> {
  const { w, h } = frameSize(pack.resolution, pack.aspect_ratio);
  const d = shot.duration;
  const file = path.join(outDir, `${shot.id}.mock.mp4`);
  const label = `${shot.id}  ${media.mode}  ${d}s`.replace(/[:'\\]/g, " ");
  const text = `drawtext=text='${label}':fontsize=${Math.round(Math.min(w, h) / 14)}:fontcolor=white:box=1:boxcolor=black@0.6:x=(w-text_w)/2:y=h-text_h-40`;
  const audio = ["-f", "lavfi", "-i", `sine=frequency=440:duration=${d}`];
  const out = ["-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", file];

  if (media.mode === "image") {
    const frames = d * 24;
    execFileSync("ffmpeg", [
      "-y", "-loglevel", "error", "-loop", "1", "-i", media.startImage!, ...audio,
      "-filter_complex",
      `[0:v]scale=${w * 2}:${h * 2}:force_original_aspect_ratio=increase,crop=${w * 2}:${h * 2},` +
        `zoompan=z='min(zoom+0.0015,1.3)':d=${frames}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=${w}x${h}:fps=24,${text}[v]`,
      "-map", "[v]", "-map", "1:a", "-t", String(d), ...out,
    ]);
  } else if (media.mode === "reference") {
    const inset = Math.round(Math.min(w, h) / 2.5);
    execFileSync("ffmpeg", [
      "-y", "-loglevel", "error",
      "-f", "lavfi", "-i", `testsrc2=size=${w}x${h}:rate=24:duration=${d}`,
      "-i", media.refs[0].file, ...audio,
      "-filter_complex",
      `[1:v]scale=${inset}:${inset}:force_original_aspect_ratio=decrease[ref];[0:v][ref]overlay=(W-w)/2:60,${text}[v]`,
      "-map", "[v]", "-map", "2:a", ...out,
    ]);
  } else {
    execFileSync("ffmpeg", [
      "-y", "-loglevel", "error",
      "-f", "lavfi", "-i", `testsrc2=size=${w}x${h}:rate=24:duration=${d}`, ...audio,
      "-vf", text, ...out,
    ]);
  }
  return { status: "completed", request_id: `mock-${shot.id}`, video_url: file };
}

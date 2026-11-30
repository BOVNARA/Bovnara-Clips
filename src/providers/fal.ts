import { fal } from "@fal-ai/client";
import type { PromptPack, Shot } from "../schema.js";
import type { GenOutcome } from "./index.js";

export async function generateFal(pack: PromptPack, shot: Shot, prompt: string): Promise<GenOutcome> {
  const key = process.env.FAL_KEY;
  if (!key) return { status: "failed", error: "FAL_KEY is not set (.env.local or ~/.supercmo/.env)" };
  fal.config({ credentials: key });

  try {
    const result = await fal.subscribe(pack.model, {
      input: {
        prompt,
        duration: String(shot.duration),
        resolution: pack.resolution,
        aspect_ratio: pack.aspect_ratio,
        generate_audio: pack.generate_audio,
      },
      logs: false,
    });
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

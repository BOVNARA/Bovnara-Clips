import { config, higgsfield } from "@higgsfield/client/v2";
import type { PromptPack, Shot } from "../schema.js";
import type { ShotMedia } from "../media.js";
import type { GenOutcome } from "./index.js";

export async function generateHiggsfield(pack: PromptPack, shot: Shot, prompt: string, media: ShotMedia): Promise<GenOutcome> {
  if (media.mode !== "text") {
    return { status: "failed", error: "cast, product and start-image shots run on the fal provider; Higgsfield here is text-to-video only" };
  }
  const credentials = process.env.HF_CREDENTIALS;
  if (!credentials) return { status: "failed", error: "HF_CREDENTIALS is not set in .env.local" };
  config({ credentials });

  try {
    const result = await higgsfield.subscribe(pack.model, {
      input: {
        prompt,
        duration: shot.duration,
        resolution: pack.resolution,
        aspect_ratio: pack.aspect_ratio,
        generate_audio: pack.generate_audio,
        // 480p runs as a cheap draft that can later be finalized at 1080p.
        draft: pack.resolution === "480p",
      },
      withPolling: true,
    });
    const status: string = result.status;
    if (status === "completed" && result.video?.url) {
      return { status: "completed", request_id: result.request_id, video_url: result.video.url };
    }
    if (status === "nsfw") return { status: "moderated", request_id: result.request_id };
    if (status === "canceled") return { status: "canceled", request_id: result.request_id };
    return { status: "failed", request_id: result.request_id, error: `status ${status}` };
  } catch (err) {
    return { status: "failed", error: err instanceof Error ? err.message : String(err) };
  }
}

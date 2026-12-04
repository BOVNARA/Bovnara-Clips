import type { PromptPack, Shot } from "./schema.js";
import { modelFor, type ShotMode } from "./media.js";

// Rates checked 2026-11-30. Re-check before big runs: prices change.
// fal Seedance bills per 1,000 video tokens; Higgsfield bills per output second.
type Rate =
  | { kind: "free" }
  | { kind: "tokens"; usdPer1k: number }
  | { kind: "second"; usdPerSecond: Partial<Record<string, number>> };

const RATES: Record<string, Rate> = {
  "mock:test-pattern": { kind: "free" },
  "fal:bytedance/seedance-2.5/flash/text-to-video": { kind: "tokens", usdPer1k: 0.014 },
  "fal:bytedance/seedance-2.5/us/text-to-video": { kind: "tokens", usdPer1k: 0.0214 },
  "fal:bytedance/seedance-2.5/flash/image-to-video": { kind: "tokens", usdPer1k: 0.014 },
  "fal:bytedance/seedance-2.5/flash/reference-to-video": { kind: "tokens", usdPer1k: 0.014 },
  "fal:bytedance/seedance-2.0/mini/text-to-video": { kind: "tokens", usdPer1k: 0.007 },
  // Higgsfield publishes the 480p draft and 1080p rates only; 720p is billed
  // at the 1080p rate here so the estimate errs high.
  "higgsfield:bytedance/seedance-2.5/text-to-video": {
    kind: "second",
    usdPerSecond: { "480p": 0.1177, "720p": 0.6518, "1080p": 0.6518 },
  },
};

const SHORT_SIDE: Record<string, number> = { "480p": 480, "720p": 720, "1080p": 1080, "2k": 1440, "4k": 2160 };

export function frameSize(resolution: string, aspect: string): { w: number; h: number } {
  const short = SHORT_SIDE[resolution] ?? 720;
  const [a, b] = aspect.split(":").map(Number);
  const long = Math.round((short * Math.max(a, b)) / Math.min(a, b) / 2) * 2;
  return a >= b ? { w: long, h: short } : { w: short, h: long };
}

/** Estimated USD for one shot. Throws for a model with no known rate. */
export function estimateShot(pack: PromptPack, shot: Shot, mode: ShotMode = "text"): number {
  const key = `${pack.provider}:${modelFor(pack, mode)}`;
  const rate = RATES[key];
  if (!rate) {
    throw new Error(
      `No price on file for ${key}. Add it to src/pricing.ts before generating.`,
    );
  }
  if (rate.kind === "free") return 0;
  if (rate.kind === "second") {
    const perSec = rate.usdPerSecond[pack.resolution];
    if (perSec === undefined) throw new Error(`${key} has no rate for ${pack.resolution}`);
    return perSec * shot.duration;
  }
  // Seedance token count: width x height x 24 fps x seconds / 1024.
  const { w, h } = frameSize(pack.resolution, pack.aspect_ratio);
  const tokens = (w * h * 24 * shot.duration) / 1024;
  return (tokens / 1000) * rate.usdPer1k;
}

/**
 * Cast portraits. fal lists Nano Banana 2.1 at "$1 per unit" without saying what a unit is,
 * so this budgets $1 per image, which errs high. Check the bill after the first run.
 */
export const PORTRAIT_MODEL = "google/nano-banana-2.1";
export const PORTRAIT_EST_USD = 1;

export function knownModels(): string[] {
  return Object.keys(RATES);
}

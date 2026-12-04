import { z } from "zod";

export const ProviderName = z.enum(["mock", "fal", "higgsfield"]);
export type ProviderName = z.infer<typeof ProviderName>;

/**
 * A shot has two layers:
 * - `scene`: the novel. Full prose with story, emotion, senses and atmosphere.
 *   It guides the writing and the review; it is never sent to the model raw.
 * - the direction fields (framing, camera, ...). These compile into the model prompt.
 * A shot may instead give a hand-written `prompt`, which is sent as-is.
 */
export const Shot = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/, "use lowercase letters, digits and dashes"),
    duration: z.number().int().min(4).max(30),
    scene: z.string().optional(),
    framing: z.string().optional(),
    camera: z.string().optional(),
    subject: z.string().optional(),
    action: z.string().optional(),
    setting: z.string().optional(),
    atmosphere: z.string().optional(),
    lens: z.string().optional(),
    lighting: z.string().optional(),
    sound: z.string().optional(),
    /** The shot's job for the viewer (hook, pattern interrupt, payoff...). Shown in compiled.md, not sent. */
    beat: z.string().optional(),
    /** Extra characters or products whose reference images this shot should use. */
    refs: z.array(z.string()).optional(),
    /** Animate this exact image (path relative to the project) as the first frame. */
    start_image: z.string().optional(),
    prompt: z.string().optional(),
  })
  .refine((s) => s.prompt || (s.framing && s.camera && s.action), {
    message: "give either `prompt`, or at least `framing`, `camera` and `action`",
  });
export type Shot = z.infer<typeof Shot>;

export const PromptPack = z.object({
  project: z.string().min(1),
  provider: ProviderName,
  model: z.string().min(1),
  aspect_ratio: z.enum(["16:9", "4:3", "1:1", "3:4", "9:16", "21:9"]),
  resolution: z.enum(["480p", "720p", "1080p"]),
  generate_audio: z.boolean().default(true),
  budget_usd: z.number().positive(),
  /**
   * Fixed descriptions, keyed by name. A shot's `subject` names one; its text is inserted
   * verbatim. A value of "@cast:<name>" pulls the description and reference images from cast/.
   */
  characters: z.record(z.string(), z.string()).default({}),
  /** Products with real photos (paths relative to the project), keyed by name. */
  products: z
    .record(z.string(), z.object({ description: z.string().min(1), images: z.array(z.string()).min(1) }))
    .default({}),
  /** The film's look (palette, grade, texture), appended to every compiled prompt. */
  look: z.string().optional(),
  shots: z.array(Shot).min(1),
});
export type PromptPack = z.infer<typeof PromptPack>;

export interface ShotResult {
  status: "completed" | "failed" | "moderated" | "canceled";
  provider: ProviderName;
  model: string;
  resolution: string;
  request_id?: string;
  video_url?: string;
  file?: string;
  error?: string;
  est_cost_usd: number;
  prompt: string;
  generated_at: string;
  /** Final-quality version of this render, made by `upscale`. */
  upscaled?: {
    resolution: string;
    tier: string;
    file: string;
    video_url?: string;
    request_id?: string;
    est_cost_usd: number;
    at: string;
  };
}

export interface Results {
  spent_estimate_usd: number;
  shots: Record<string, ShotResult[]>;
}

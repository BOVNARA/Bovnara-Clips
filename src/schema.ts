import { z } from "zod";

export const ProviderName = z.enum(["mock", "fal", "higgsfield"]);
export type ProviderName = z.infer<typeof ProviderName>;

export const Shot = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/, "use lowercase letters, digits and dashes"),
  duration: z.number().int().min(4).max(30),
  prompt: z.string().min(1),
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
}

export interface Results {
  spent_estimate_usd: number;
  shots: Record<string, ShotResult[]>;
}

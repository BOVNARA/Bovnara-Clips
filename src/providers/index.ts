import type { PromptPack, ProviderName, Shot } from "../schema.js";
import type { ShotMedia } from "../media.js";
import { generateMock } from "./mock.js";
import { generateFal } from "./fal.js";
import { generateHiggsfield } from "./higgsfield.js";

export interface GenOutcome {
  status: "completed" | "failed" | "moderated" | "canceled";
  request_id?: string;
  /** Remote URL to download, or a local path for the mock provider. */
  video_url?: string;
  error?: string;
}

export type Generator = (
  pack: PromptPack, shot: Shot, prompt: string, media: ShotMedia, outDir: string,
) => Promise<GenOutcome>;

const GENERATORS: Record<ProviderName, Generator> = {
  mock: generateMock,
  fal: generateFal,
  higgsfield: generateHiggsfield,
};

export function getGenerator(name: ProviderName): Generator {
  return GENERATORS[name];
}

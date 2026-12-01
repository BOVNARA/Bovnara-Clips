import fs from "node:fs";
import path from "node:path";
import type { PromptPack, Shot } from "./schema.js";
import { castBlockers, castRefs, loadCast } from "./cast.js";

export type ShotMode = "text" | "image" | "reference";

export interface ShotMedia {
  mode: ShotMode;
  /** Absolute path of the first frame, in image mode. */
  startImage?: string;
  /** Reference images in the order they are sent: @Image1, @Image2, ... */
  refs: { label: string; file: string }[];
  /** Problems that must block generation. */
  errors: string[];
}

const MAX_REFS = 10;
const castName = (value: string) => (value.startsWith("@cast:") ? value.slice(6) : undefined);

/** The fixed text for a character, cast member or product, or undefined if unknown. */
export function describe(pack: PromptPack, name: string): string | undefined {
  const value = pack.characters[name];
  if (value !== undefined) {
    const cast = castName(value);
    if (!cast) return value;
    try {
      return loadCast(cast).description;
    } catch {
      return undefined;
    }
  }
  return pack.products[name]?.description;
}

export function resolveShotMedia(pack: PromptPack, shot: Shot, projectDir: string): ShotMedia {
  const errors: string[] = [];
  const refs: ShotMedia["refs"] = [];
  const names = [...new Set([shot.subject, ...(shot.refs ?? [])].filter((n): n is string => !!n))];

  for (const name of names) {
    const value = pack.characters[name];
    const product = pack.products[name];
    if (value === undefined && !product) {
      errors.push(`"${name}" is not defined in "characters" or "products"`);
      continue;
    }
    if (product) {
      for (const img of product.images) {
        const file = path.resolve(projectDir, img);
        if (fs.existsSync(file)) refs.push({ label: name, file });
        else errors.push(`product "${name}" image not found: ${img}`);
      }
      continue;
    }
    const cast = castName(value!);
    if (!cast) continue; // plain text character: described, no images
    try {
      const profile = loadCast(cast);
      errors.push(...castBlockers(profile));
      const files = castRefs(cast);
      if (files.length === 0) errors.push(`cast "${cast}" has no reference images in cast/${cast}/refs/`);
      for (const file of files) refs.push({ label: name, file });
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
    }
  }

  if (refs.length > MAX_REFS) errors.push(`${refs.length} reference images; the model accepts ${MAX_REFS}`);

  let startImage: string | undefined;
  if (shot.start_image) {
    startImage = path.resolve(projectDir, shot.start_image);
    if (!fs.existsSync(startImage)) errors.push(`start_image not found: ${shot.start_image}`);
  }

  const mode: ShotMode = startImage ? "image" : refs.length ? "reference" : "text";
  return { mode, startImage, refs, errors };
}

/** The model endpoint for a shot's mode. Seedance on fal has sibling endpoints per mode. */
export function modelFor(pack: PromptPack, mode: ShotMode): string {
  if (pack.provider !== "fal" || mode === "text") return pack.model;
  if (!pack.model.endsWith("/text-to-video")) return pack.model;
  return pack.model.replace(/\/text-to-video$/, mode === "image" ? "/image-to-video" : "/reference-to-video");
}

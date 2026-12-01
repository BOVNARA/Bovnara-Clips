import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

/**
 * The cast: reusable digital characters shared by every project, in `cast/<name>/`.
 *
 * - `self`: the channel or agency owner's own digital twin.
 * - `real-person`: someone else; needs their recorded consent.
 * - `synthetic`: an AI-generated person who does not exist.
 *
 * Photos of real people go in `refs/private/`, which is git-ignored (the repo is public).
 * Synthetic references go in `refs/` and are committed.
 */
export const CastKind = z.enum(["self", "real-person", "synthetic"]);

export const CastProfile = z.object({
  name: z.string(),
  kind: CastKind,
  /** Fixed visual description, inserted verbatim into every prompt that shows them. */
  description: z.string().min(1),
  /** Who consented, when, and to what. Required for `self` and `real-person`. */
  consent: z
    .object({ given_by: z.string().min(1), date: z.string().min(1), scope: z.string().min(1) })
    .nullable()
    .default(null),
  voice: z.object({ provider: z.string(), voice_id: z.string() }).nullable().default(null),
  notes: z.string().optional(),
});
export type CastProfile = z.infer<typeof CastProfile>;

export const CAST_DIR = path.join(process.cwd(), "cast");
const IMAGE_EXT = /\.(jpe?g|png|webp)$/i;

export function castDir(name: string): string {
  if (!/^[a-z0-9-]+$/.test(name)) throw new Error(`Cast name "${name}" must be lowercase letters, digits and dashes.`);
  return path.join(CAST_DIR, name);
}

export function loadCast(name: string): CastProfile {
  const file = path.join(castDir(name), "profile.json");
  if (!fs.existsSync(file)) throw new Error(`No cast member "${name}" (expected cast/${name}/profile.json).`);
  const parsed = CastProfile.safeParse(JSON.parse(fs.readFileSync(file, "utf8")));
  if (!parsed.success) {
    throw new Error(`cast/${name}/profile.json is invalid: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
  }
  return parsed.data;
}

/** Reference images, private first (real photos beat generated ones), up to `max`. */
export function castRefs(name: string, max = 3): string[] {
  const base = path.join(castDir(name), "refs");
  const list = (dir: string) =>
    fs.existsSync(dir)
      ? fs.readdirSync(dir).filter((f) => IMAGE_EXT.test(f)).sort().map((f) => path.join(dir, f))
      : [];
  return [...list(path.join(base, "private")), ...list(base)].slice(0, max);
}

/** Problems that must block generation for this cast member. */
export function castBlockers(profile: CastProfile): string[] {
  if (profile.kind !== "synthetic" && !profile.consent) {
    return [`cast "${profile.name}" is a real person (${profile.kind}) with no consent recorded in profile.json`];
  }
  return [];
}

export function listCast(): string[] {
  return fs.existsSync(CAST_DIR)
    ? fs.readdirSync(CAST_DIR).filter((d) => fs.existsSync(path.join(CAST_DIR, d, "profile.json"))).sort()
    : [];
}

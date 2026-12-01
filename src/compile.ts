import type { PromptPack, Shot } from "./schema.js";
import { describe, type ShotMedia } from "./media.js";

const sentence = (s?: string) => {
  const t = s?.trim();
  if (!t) return "";
  const capped = t[0].toUpperCase() + t.slice(1);
  return /[.!?]$/.test(capped) ? capped : `${capped}.`;
};

/**
 * Builds the model prompt from a shot's direction fields, in the order video models
 * follow best: shot and camera first, then who and what, then where, then look and sound.
 */
export function compileShot(pack: PromptPack, shot: Shot, media?: ShotMedia): string {
  // Reference mode: tell the model which image is which (it reads them as @Image1, @Image2...).
  const legend =
    media?.mode === "reference"
      ? `Reference images: ${media.refs.map((r, i) => `@Image${i + 1} is ${r.label}`).join("; ")}. Keep their faces, build, clothing and product details exactly as shown.`
      : "";
  if (shot.prompt) return [shot.prompt.trim(), legend].filter(Boolean).join(" ");

  const subject = shot.subject ? describe(pack, shot.subject) ?? shot.subject : "";
  const parts = [
    sentence(`${shot.framing}, ${shot.camera}`),
    sentence([subject, shot.action].filter(Boolean).join(", ")),
    sentence(shot.setting),
    sentence(shot.atmosphere),
    sentence(shot.lens && `Shot on ${shot.lens}`),
    sentence(shot.lighting),
    sentence(pack.look),
    shot.sound && pack.generate_audio ? sentence(`Sound: ${shot.sound}`) : "",
    legend,
  ];
  return parts.filter(Boolean).join(" ");
}

export interface LintIssue {
  level: "error" | "warn";
  message: string;
}

const CAMERA_WORDS =
  /\b(static|locked[- ]off|push[- ]?in|pull[- ]?(back|out)|dolly|truck|pan|tilt|crane|jib|orbit|arc|track(ing)?|follow|handheld|steadicam|gimbal|drone|aerial|zoom|whip|rack focus|fpv)\b/i;
const VAGUE_WORDS = /\b(beautiful|amazing|stunning|epic|awesome|nice|cool|incredible|breathtaking|perfect)\b/i;
const NON_VISUAL = /\b(smell|scent|aroma|odou?r|taste|tastes|feels like|fragrance)\b/i;
const SEQUENCE = /\b(then|after that|afterwards|next,|finally)\b/i;

/** Flags common reasons a shot comes back wrong. Heuristics: a warning is a prompt to look, not a verdict. */
export function lintShot(pack: PromptPack, shot: Shot, media?: ShotMedia): LintIssue[] {
  const issues: LintIssue[] = [];
  const prompt = compileShot(pack, shot, media);
  const words = prompt.split(/\s+/).filter(Boolean).length;

  if (media) for (const message of media.errors) issues.push({ level: "error", message });
  else if (shot.subject && !describe(pack, shot.subject)) {
    issues.push({ level: "error", message: `"${shot.subject}" is not defined in "characters" or "products"` });
  }
  if (!CAMERA_WORDS.test(prompt)) {
    issues.push({ level: "warn", message: "no camera move named (e.g. slow push-in, dolly left, crane up, static)" });
  }
  if (words < 30) issues.push({ level: "warn", message: `only ${words} words: the model will fill the gaps itself` });
  if (words > 200) issues.push({ level: "warn", message: `${words} words: long prompts dilute; keep the novel in "scene"` });

  const vague = prompt.match(VAGUE_WORDS);
  if (vague) issues.push({ level: "warn", message: `"${vague[0]}" describes a feeling, not an image; say what is visible` });
  const sense = prompt.match(NON_VISUAL);
  if (sense) {
    issues.push({ level: "warn", message: `"${sense[0]}" can't be filmed; show it (steam, a closed-eye inhale, a wince)` });
  }
  const seq = prompt.match(SEQUENCE);
  if (seq && shot.duration <= 6) {
    issues.push({ level: "warn", message: `"${seq[0]}" suggests several actions in ${shot.duration}s; one action per shot` });
  }
  if (!shot.scene) issues.push({ level: "warn", message: `no "scene": write the novel for this moment first` });
  return issues;
}

import { config as loadEnv } from "dotenv";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PromptPack, type Results, type Shot } from "./schema.js";
import { estimateShot, frameSize, knownModels, PORTRAIT_EST_USD, PORTRAIT_MODEL } from "./pricing.js";
import { resolveShotMedia, modelFor, type ShotMedia } from "./media.js";
import { castDir, castRefs, listCast, loadCast, castBlockers } from "./cast.js";
import { getGenerator } from "./providers/index.js";
import { compileShot, lintShot } from "./compile.js";
import { estimateUpscale, upscaleClip, type UpscaleTarget, type UpscaleTier } from "./upscale.js";

// Keys load from the project file first, then the SuperCMO file. Values are never printed.
loadEnv({ path: ".env.local", quiet: true });
loadEnv({ path: path.join(os.homedir(), ".supercmo", ".env"), quiet: true });

const ROOT = process.cwd();
const PROJECTS = path.join(ROOT, "projects");
const TEMPLATES = path.join(ROOT, "templates");

const usd = (n: number) => `$${n.toFixed(2)}`;

function projectDir(slug: string): string {
  if (!/^[a-z0-9-]+$/.test(slug)) die(`Project slug "${slug}" must be lowercase letters, digits and dashes.`);
  return path.join(PROJECTS, slug);
}

function die(msg: string): never {
  console.error(`Error: ${msg}`);
  process.exit(1);
}

function loadPack(dir: string): PromptPack {
  const file = path.join(dir, "prompts.json");
  if (!fs.existsSync(file)) die(`${path.relative(ROOT, file)} not found. Run: npm run clip -- new <slug>`);
  const parsed = PromptPack.safeParse(JSON.parse(fs.readFileSync(file, "utf8")));
  if (!parsed.success) {
    die(`prompts.json is invalid:\n${parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n")}`);
  }
  const ids = parsed.data.shots.map((s) => s.id);
  const dup = ids.find((id, i) => ids.indexOf(id) !== i);
  if (dup) die(`Shot id "${dup}" is used twice.`);
  return parsed.data;
}

function loadResults(dir: string): Results {
  const file = path.join(dir, "results.json");
  return fs.existsSync(file)
    ? JSON.parse(fs.readFileSync(file, "utf8"))
    : { spent_estimate_usd: 0, shots: {} };
}

function saveResults(dir: string, results: Results): void {
  fs.writeFileSync(path.join(dir, "results.json"), JSON.stringify(results, null, 2) + "\n");
}

function latest(results: Results, id: string) {
  const runs = results.shots[id];
  return runs?.[runs.length - 1];
}

function flag(args: string[], name: string): string | undefined {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
}

// ---------- commands ----------

function cmdNew(slug: string, args: string[] = []) {
  const dir = projectDir(slug);
  if (fs.existsSync(dir)) die(`projects/${slug} already exists.`);
  const from = flag(args, "from");
  const libFile = from ? path.join(TEMPLATES, "library", `${from}.json`) : undefined;
  if (libFile && !fs.existsSync(libFile)) {
    die(`No template "${from}". Available: ${fs.readdirSync(path.join(TEMPLATES, "library")).map((f) => f.replace(/\.json$/, "")).join(", ")}`);
  }
  fs.mkdirSync(path.join(dir, "renders"), { recursive: true });
  fs.mkdirSync(path.join(dir, "assets"), { recursive: true });
  for (const name of fs.readdirSync(TEMPLATES)) {
    if (name === "library") continue;
    const text = fs.readFileSync(path.join(TEMPLATES, name), "utf8").replaceAll("{{slug}}", slug);
    fs.writeFileSync(path.join(dir, name), text);
  }
  if (libFile) fs.writeFileSync(path.join(dir, "prompts.json"), fs.readFileSync(libFile, "utf8").replaceAll("{{slug}}", slug));
  console.log(`Created projects/${slug}/ with: ${fs.readdirSync(dir).join(", ")}`);
}

function plan(pack: PromptPack, results: Results, dir: string, only?: string[]) {
  const shots = pack.shots.filter((s) =>
    only ? only.includes(s.id) : latest(results, s.id)?.status !== "completed",
  );
  const rows = shots.map((s) => {
    const media = resolveShotMedia(pack, s, dir);
    return { shot: s, media, cost: estimateShot(pack, s, media.mode) };
  });
  const total = rows.reduce((a, r) => a + r.cost, 0);
  return { rows, total };
}

function printPlan(pack: PromptPack, results: Results, rows: { shot: Shot; media: ShotMedia; cost: number }[], total: number) {
  console.log(`Provider: ${pack.provider}  Model: ${pack.model}  ${pack.resolution} ${pack.aspect_ratio}`);
  for (const { shot, media, cost } of rows) {
    const refs = media.mode === "reference" ? ` (${media.refs.length} ref images)` : "";
    console.log(`  ${shot.id.padEnd(20)} ${String(shot.duration).padStart(2)}s  ${media.mode.padEnd(10)}~${usd(cost)}${refs}`);
  }
  console.log(`This run:      ~${usd(total)} for ${rows.length} shot(s)`);
  console.log(`Already spent: ~${usd(results.spent_estimate_usd)}`);
  console.log(`Budget cap:     ${usd(pack.budget_usd)}`);
}

function cmdEstimate(slug: string, args: string[]) {
  const dir = projectDir(slug);
  const pack = loadPack(dir);
  const results = loadResults(dir);
  const only = flag(args, "shots")?.split(",");
  const { rows, total } = plan(pack, results, dir, only);
  printPlan(pack, results, rows, total);
}

async function download(url: string, file: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`download failed: HTTP ${res.status}`);
  fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
}

async function cmdGenerate(slug: string, args: string[]) {
  const dir = projectDir(slug);
  const pack = loadPack(dir);
  const results = loadResults(dir);
  const only = flag(args, "shots")?.split(",");
  if (only) for (const id of only) if (!pack.shots.some((s) => s.id === id)) die(`No shot "${id}" in prompts.json.`);

  const { rows, total } = plan(pack, results, dir, only);
  if (rows.length === 0) {
    console.log("Every shot already has a completed render. Pass --shots a,b to regenerate specific shots.");
    return;
  }
  printPlan(pack, results, rows, total);

  const errors = rows.flatMap(({ shot }) =>
    lintShot(pack, shot, resolveShotMedia(pack, shot, dir))
      .filter((i) => i.level === "error")
      .map((i) => `${shot.id}: ${i.message}`),
  );
  if (pack.provider === "higgsfield") {
    for (const { shot, media } of rows) {
      if (media.mode !== "text") errors.push(`${shot.id}: ${media.mode} shots need the fal provider`);
    }
  }
  if (errors.length) die(`Fix these before generating:\n  ${errors.join("\n  ")}`);

  if (results.spent_estimate_usd + total > pack.budget_usd) {
    die(`This run would exceed the budget cap. Raise budget_usd in prompts.json or generate fewer shots.`);
  }
  if (pack.provider !== "mock" && !args.includes("--yes")) {
    console.log("\nDry run: nothing was submitted. Re-run with --yes to spend this.");
    return;
  }

  const renders = path.join(dir, "renders");
  fs.mkdirSync(renders, { recursive: true });
  const generate = getGenerator(pack.provider);
  let failures = 0;

  for (const { shot, media, cost } of rows) {
    console.log(`\n[${shot.id}] submitting (${media.mode})...`);
    const prompt = compileShot(pack, shot, media);
    const out = await generate(pack, shot, prompt, media, renders);
    const attempt = (results.shots[shot.id]?.length ?? 0) + 1;
    let file: string | undefined;

    if (out.status === "completed" && out.video_url) {
      file = path.join(renders, `${shot.id}.v${attempt}.mp4`);
      if (pack.provider === "mock") fs.renameSync(out.video_url, file);
      else await download(out.video_url, file);
      console.log(`[${shot.id}] completed -> ${path.relative(ROOT, file)}`);
      if (pack.provider !== "mock") console.log(`[${shot.id}] video URL: ${out.video_url}`);
    } else {
      failures++;
      console.error(`[${shot.id}] ${out.status}${out.error ? `: ${out.error}` : ""}. No video for this shot.`);
    }

    // Charge the estimate only for completed renders; failed requests are usually not billed.
    if (out.status === "completed") results.spent_estimate_usd += cost;
    (results.shots[shot.id] ??= []).push({
      status: out.status,
      provider: pack.provider,
      model: modelFor(pack, media.mode),
      resolution: pack.resolution,
      request_id: out.request_id,
      video_url: pack.provider === "mock" ? undefined : out.video_url,
      file: file ? path.relative(dir, file) : undefined,
      error: out.error,
      est_cost_usd: out.status === "completed" ? cost : 0,
      prompt,
      generated_at: new Date().toISOString(),
    });
    saveResults(dir, results);
  }

  console.log(`\nDone: ${rows.length - failures} completed, ${failures} not completed. Spent so far ~${usd(results.spent_estimate_usd)}.`);
  if (failures) process.exitCode = 2;
}

function cmdFrames(slug: string, args: string[]) {
  const dir = projectDir(slug);
  const pack = loadPack(dir);
  const results = loadResults(dir);
  const outDir = path.join(dir, "review");
  fs.mkdirSync(outDir, { recursive: true });
  const only = flag(args, "shots")?.split(",");

  for (const shot of pack.shots) {
    if (only && !only.includes(shot.id)) continue;
    const run = latest(results, shot.id);
    if (run?.status !== "completed" || !run.file) {
      console.log(`  ${shot.id}: no completed render, skipped`);
      continue;
    }
    const src = path.join(dir, run.file);
    const sheet = path.join(outDir, `${shot.id}.jpg`);
    // One contact sheet per shot: 4 frames spread across the clip.
    execFileSync("ffmpeg", [
      "-y", "-loglevel", "error", "-i", src,
      "-vf", `fps=4/${shot.duration},scale=480:-2,tile=4x1`,
      "-frames:v", "1", sheet,
    ]);
    console.log(`  ${shot.id}: ${path.relative(ROOT, sheet)}`);
  }
}

function cmdCompile(slug: string) {
  const dir = projectDir(slug);
  const pack = loadPack(dir);
  let errors = 0;
  let warnings = 0;
  const md = [`# Compiled prompts: ${slug}`, "", "Generated by `npm run clip -- compile`. Edit prompts.json, not this file.", ""];

  for (const shot of pack.shots) {
    const media = resolveShotMedia(pack, shot, dir);
    const prompt = compileShot(pack, shot, media);
    const issues = lintShot(pack, shot, media);
    errors += issues.filter((i) => i.level === "error").length;
    warnings += issues.filter((i) => i.level === "warn").length;
    const words = prompt.split(/\s+/).length;

    md.push(`## ${shot.id} (${shot.duration}s, ${media.mode} mode)`, "");
    if (media.startImage) md.push(`First frame: \`${path.relative(dir, media.startImage)}\``, "");
    if (media.refs.length) md.push(`References: ${media.refs.map((r, i) => `@Image${i + 1} ${r.label}`).join(", ")}`, "");
    if (shot.beat) md.push(`**Beat:** ${shot.beat}`, "");
    if (shot.scene) md.push("**Scene**", "", `> ${shot.scene.trim().replace(/\n/g, "\n> ")}`, "");
    md.push(`**Prompt sent to the model** (${words} words)`, "", "```text", prompt, "```", "");
    if (issues.length) md.push("**Checks**", "", ...issues.map((i) => `- ${i.level}: ${i.message}`), "");

    console.log(`${shot.id.padEnd(20)} ${String(words).padStart(3)} words  ${issues.length ? issues.map((i) => `${i.level}: ${i.message}`).join("\n" + " ".repeat(31)) : "ok"}`);
  }
  fs.writeFileSync(path.join(dir, "compiled.md"), md.join("\n"));
  console.log(`\n${errors} error(s), ${warnings} warning(s). Full prompts: projects/${slug}/compiled.md`);
  if (errors) process.exitCode = 1;
}

async function cmdUpscale(slug: string, args: string[]) {
  const dir = projectDir(slug);
  const pack = loadPack(dir);
  const results = loadResults(dir);
  const target = (flag(args, "to") ?? "1080p") as UpscaleTarget;
  const tier = (flag(args, "tier") ?? "standard") as UpscaleTier;
  if (!["1080p", "2k", "4k"].includes(target)) die("--to must be 1080p, 2k or 4k");
  if (!["standard", "pro"].includes(tier)) die("--tier must be standard or pro");
  const only = flag(args, "shots")?.split(",");

  const todo = pack.shots.filter((s) => {
    if (only && !only.includes(s.id)) return false;
    const run = latest(results, s.id);
    return run?.status === "completed" && !!run.file && (!!only || run.upscaled?.resolution !== target);
  });
  const skipped = pack.shots.filter((s) => (!only || only.includes(s.id)) && latest(results, s.id)?.status !== "completed");
  if (skipped.length) console.log(`No completed render yet (skipped): ${skipped.map((s) => s.id).join(", ")}`);
  if (!todo.length) return console.log("Nothing to upscale.");

  const rows = todo.map((s) => ({ shot: s, cost: estimateUpscale(s.duration, tier, pack.provider) }));
  const total = rows.reduce((a, r) => a + r.cost, 0);
  console.log(`Upscale to ${target} (${tier}) with ${pack.provider === "mock" ? "ffmpeg (mock, free)" : "ByteDance upscaler on fal"}`);
  for (const { shot, cost } of rows) console.log(`  ${shot.id.padEnd(20)} ${String(shot.duration).padStart(2)}s  ~${usd(cost)}`);
  console.log(`This run:      ~${usd(total)}\nAlready spent: ~${usd(results.spent_estimate_usd)}\nBudget cap:     ${usd(pack.budget_usd)}`);
  if (results.spent_estimate_usd + total > pack.budget_usd) die("This run would exceed the budget cap.");
  if (pack.provider !== "mock" && !args.includes("--yes")) return console.log("\nDry run: nothing was submitted. Re-run with --yes to spend this.");

  for (const { shot, cost } of rows) {
    const run = latest(results, shot.id)!;
    const src = path.join(dir, run.file!);
    const out = src.replace(/\.mp4$/, `.${target}.mp4`);
    console.log(`\n[${shot.id}] upscaling to ${target}...`);
    const r = await upscaleClip(pack, src, out, target, tier);
    if (r.status !== "completed") {
      console.error(`[${shot.id}] failed: ${r.error}. No upscaled file.`);
      process.exitCode = 2;
      continue;
    }
    results.spent_estimate_usd += cost;
    run.upscaled = {
      resolution: target, tier, file: path.relative(dir, r.file!), video_url: r.video_url,
      request_id: r.request_id, est_cost_usd: cost, at: new Date().toISOString(),
    };
    saveResults(dir, results);
    console.log(`[${shot.id}] completed -> ${path.relative(ROOT, r.file!)}`);
  }
}

function hasAudio(file: string): boolean {
  const out = execFileSync("ffprobe", [
    "-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", file,
  ]).toString();
  return out.trim().length > 0;
}

function cmdStitch(slug: string, args: string[] = []) {
  const dir = projectDir(slug);
  const pack = loadPack(dir);
  const results = loadResults(dir);
  const final = args.includes("--final");

  const missing = pack.shots.filter((s) => latest(results, s.id)?.status !== "completed");
  if (missing.length) die(`These shots have no completed render yet: ${missing.map((s) => s.id).join(", ")}`);

  let res = pack.resolution as string;
  if (final) {
    const ups = pack.shots.map((s) => latest(results, s.id)!.upscaled);
    const notUp = pack.shots.filter((_, i) => !ups[i]).map((s) => s.id);
    if (notUp.length) die(`--final needs every shot upscaled. Missing: ${notUp.join(", ")}. Run: npm run clip -- upscale ${slug}`);
    const resSet = new Set(ups.map((u) => u!.resolution));
    if (resSet.size > 1) die(`Shots are upscaled to different resolutions (${[...resSet].join(", ")}). Upscale them to one.`);
    res = [...resSet][0];
  }
  const { w, h } = frameSize(res, pack.aspect_ratio);

  const work = path.join(dir, "renders", ".stitch");
  fs.mkdirSync(work, { recursive: true });
  const parts: string[] = [];

  // Normalize each clip to one size, frame rate and audio format so they join cleanly.
  pack.shots.forEach((shot, i) => {
    const run = latest(results, shot.id)!;
    const src = path.join(dir, final ? run.upscaled!.file : run.file!);
    const part = path.join(work, `${String(i).padStart(3, "0")}.mp4`);
    const audioIn = hasAudio(src) ? [] : ["-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo"];
    execFileSync("ffmpeg", [
      "-y", "-loglevel", "error", "-i", src, ...audioIn,
      "-vf", `scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2,fps=24,setsar=1`,
      "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-ar", "48000", "-ac", "2",
      "-shortest", part,
    ]);
    parts.push(part);
  });

  const list = path.join(work, "list.txt");
  fs.writeFileSync(list, parts.map((p) => `file '${p}'`).join("\n") + "\n");
  const out = path.join(dir, final ? `${slug}.${res}.mp4` : `${slug}.mp4`);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", out]);
  fs.rmSync(work, { recursive: true, force: true });

  const secs = Number(
    execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out]).toString(),
  );
  console.log(`Stitched ${parts.length} shots -> ${path.relative(ROOT, out)} (${secs.toFixed(1)}s, ${w}x${h})`);
}

function cmdStatus(slug: string) {
  const dir = projectDir(slug);
  const pack = loadPack(dir);
  const results = loadResults(dir);
  console.log(`${pack.project}: ${pack.provider} ${pack.model}, budget ${usd(pack.budget_usd)}, spent ~${usd(results.spent_estimate_usd)}`);
  for (const shot of pack.shots) {
    const runs = results.shots[shot.id] ?? [];
    const last = runs[runs.length - 1];
    console.log(`  ${shot.id.padEnd(20)} ${last ? `${last.status} (attempt ${runs.length})` : "not generated"}`);
  }
}

// ---------- cast ----------

function cmdCastNew(name: string, args: string[]) {
  const kind = flag(args, "kind") ?? "synthetic";
  if (!["self", "real-person", "synthetic"].includes(kind)) die(`--kind must be self, real-person or synthetic`);
  const dir = castDir(name);
  if (fs.existsSync(dir)) die(`cast/${name} already exists.`);
  fs.mkdirSync(path.join(dir, "refs", "private"), { recursive: true });
  const profile = {
    name,
    kind,
    description: "Replace with a fixed visual description: age, face, hair, build, signature clothing.",
    consent: null,
    voice: null,
    notes:
      kind === "synthetic"
        ? "AI-generated person. Label as AI where platforms require it."
        : 'Real photos go in refs/private/ (never committed). Before use, replace consent null with {"given_by": "...", "date": "YYYY-MM-DD", "scope": "what this likeness may be used for"}.',
  };
  fs.writeFileSync(path.join(dir, "profile.json"), JSON.stringify(profile, null, 2) + "\n");
  console.log(`Created cast/${name}/ (${kind}).`);
  console.log(kind === "synthetic"
    ? `Next: write the description in profile.json, then: npm run clip -- cast portrait ${name}`
    : `Next: fill description and consent in profile.json, and put 3-6 clear photos in cast/${name}/refs/private/`);
}

function cmdCastShow(name: string) {
  const p = loadCast(name);
  const refs = castRefs(name, 99);
  console.log(`${p.name} (${p.kind})`);
  console.log(`  description: ${p.description}`);
  console.log(`  consent:     ${p.consent ? `${p.consent.given_by}, ${p.consent.date}: ${p.consent.scope}` : "none"}`);
  console.log(`  voice:       ${p.voice ? `${p.voice.provider} ${p.voice.voice_id}` : "none"}`);
  console.log(`  refs:        ${refs.length ? refs.map((r) => path.relative(ROOT, r)).join(", ") : "none"}`);
  const blockers = castBlockers(p);
  if (refs.length === 0) blockers.push("no reference images");
  console.log(blockers.length ? `  NOT READY:   ${blockers.join("; ")}` : "  ready to use as \"@cast:" + name + "\"");
}

function cmdCastList() {
  const names = listCast();
  if (!names.length) return console.log("No cast yet. Create one: npm run clip -- cast new <name> --kind synthetic|self|real-person");
  for (const n of names) {
    const p = loadCast(n);
    const ready = castBlockers(p).length === 0 && castRefs(n).length > 0;
    console.log(`  ${n.padEnd(16)} ${p.kind.padEnd(12)} ${String(castRefs(n, 99).length).padStart(2)} refs  ${ready ? "ready" : "not ready"}`);
  }
}

async function cmdCastPortrait(name: string, args: string[]) {
  const p = loadCast(name);
  if (p.kind !== "synthetic") die(`"${name}" is a real person: use real photos in cast/${name}/refs/private/, not generated ones.`);
  if (p.description.startsWith("Replace with")) die(`Write the description in cast/${name}/profile.json first.`);

  const prompt =
    `Character reference sheet of one person: ${p.description}. ` +
    "Three views side by side on a plain light-grey studio background: front, three-quarter and profile, " +
    "full head and shoulders, neutral expression, soft even studio lighting, photorealistic, sharp focus, " +
    "no text, no logos, same person and same clothing in every view.";

  console.log(`Model: ${PORTRAIT_MODEL}  Estimate: ~${usd(PORTRAIT_EST_USD)} (budgeted high; fal's unit is unspecified)`);
  if (!args.includes("--yes")) return console.log("Dry run: nothing was submitted. Re-run with --yes to spend this.");
  const key = process.env.FAL_KEY;
  if (!key) die("FAL_KEY is not set (.env.local or ~/.supercmo/.env)");

  const { fal } = await import("@fal-ai/client");
  fal.config({ credentials: key });
  const result = await fal.subscribe(PORTRAIT_MODEL, {
    input: { prompt, aspect_ratio: "16:9", resolution: "2K", output_format: "png", num_images: 1 },
    logs: false,
  });
  const url = (result.data as { images?: { url?: string }[] })?.images?.[0]?.url;
  if (!url) die(`No image returned (request ${result.requestId}).`);
  const refsDir = path.join(castDir(name), "refs");
  const n = fs.readdirSync(refsDir).filter((f) => f.startsWith("portrait-")).length + 1;
  const file = path.join(refsDir, `portrait-${n}.png`);
  await download(url, file);
  console.log(`Saved ${path.relative(ROOT, file)}. Look at it before using it; regenerate if the face or clothing is off.`);
}

async function cmdCast(sub: string, args: string[]) {
  const name = args[0];
  if (sub === "list") return cmdCastList();
  if (!name) die("Missing cast name.");
  switch (sub) {
    case "new": return cmdCastNew(name, args);
    case "show": return cmdCastShow(name);
    case "portrait": return cmdCastPortrait(name, args);
    default: die(`Unknown cast command "${sub}".`);
  }
}

const HELP = `Usage: npm run clip -- <command> <slug> [options]

  new <slug> [--from <template>]  Create projects/<slug>/ (templates/library: longform-explainer,
                                  shortform-reel, niche-modest-fashion-ramadan)
  compile <slug>                  Build each shot's model prompt, check it, write compiled.md
  estimate <slug> [--shots a,b]   Show the cost of the next run, generating nothing
  generate <slug> [--shots a,b] [--yes]
                                  Generate missing shots (or the listed ones).
                                  Paid providers need --yes; without it, a dry run.
  frames <slug> [--shots a,b]     Write a 4-frame contact sheet per shot to review/
  upscale <slug> [--to 1080p|2k|4k] [--tier standard|pro] [--shots a,b] [--yes]
                                  Upscale approved drafts to final quality (paid needs --yes)
  stitch <slug> [--final]         Join the latest render of every shot into <slug>.mp4;
                                  --final uses the upscaled versions -> <slug>.<res>.mp4
  status <slug>                   Show each shot's latest status and spend

  cast list                       List digital characters and whether they're ready
  cast new <name> --kind synthetic|self|real-person
                                  Create cast/<name>/ (real people need consent + photos)
  cast show <name>                Show a cast member's profile, references and blockers
  cast portrait <name> [--yes]    Generate a reference sheet for a synthetic character

Known models: ${knownModels().join(", ")}`;

async function main() {
  const [cmd, slug, ...rest] = process.argv.slice(2);
  if (!cmd || cmd === "help" || cmd === "--help") return console.log(HELP);
  if (cmd === "cast") return cmdCast(slug ?? "", rest);
  if (!slug) die(`Missing project slug.\n\n${HELP}`);

  switch (cmd) {
    case "new": return cmdNew(slug, rest);
    case "compile": return cmdCompile(slug);
    case "estimate": return cmdEstimate(slug, rest);
    case "generate": return cmdGenerate(slug, rest);
    case "frames": return cmdFrames(slug, rest);
    case "upscale": return cmdUpscale(slug, rest);
    case "stitch": return cmdStitch(slug, rest);
    case "status": return cmdStatus(slug);
    default: die(`Unknown command "${cmd}".\n\n${HELP}`);
  }
}

main().catch((err) => die(err instanceof Error ? err.message : String(err)));

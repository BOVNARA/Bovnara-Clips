import { config as loadEnv } from "dotenv";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PromptPack, type Results, type Shot } from "./schema.js";
import { estimateShot, frameSize, knownModels } from "./pricing.js";
import { getGenerator } from "./providers/index.js";
import { compileShot, lintShot } from "./compile.js";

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

function cmdNew(slug: string) {
  const dir = projectDir(slug);
  if (fs.existsSync(dir)) die(`projects/${slug} already exists.`);
  fs.mkdirSync(path.join(dir, "renders"), { recursive: true });
  for (const name of fs.readdirSync(TEMPLATES)) {
    const text = fs.readFileSync(path.join(TEMPLATES, name), "utf8").replaceAll("{{slug}}", slug);
    fs.writeFileSync(path.join(dir, name), text);
  }
  console.log(`Created projects/${slug}/ with: ${fs.readdirSync(dir).join(", ")}`);
}

function plan(pack: PromptPack, results: Results, only?: string[]) {
  const shots = pack.shots.filter((s) =>
    only ? only.includes(s.id) : latest(results, s.id)?.status !== "completed",
  );
  const rows = shots.map((s) => ({ shot: s, cost: estimateShot(pack, s) }));
  const total = rows.reduce((a, r) => a + r.cost, 0);
  return { rows, total };
}

function printPlan(pack: PromptPack, results: Results, rows: { shot: Shot; cost: number }[], total: number) {
  console.log(`Provider: ${pack.provider}  Model: ${pack.model}  ${pack.resolution} ${pack.aspect_ratio}`);
  for (const { shot, cost } of rows) console.log(`  ${shot.id.padEnd(20)} ${String(shot.duration).padStart(2)}s  ~${usd(cost)}`);
  console.log(`This run:      ~${usd(total)} for ${rows.length} shot(s)`);
  console.log(`Already spent: ~${usd(results.spent_estimate_usd)}`);
  console.log(`Budget cap:     ${usd(pack.budget_usd)}`);
}

function cmdEstimate(slug: string, args: string[]) {
  const dir = projectDir(slug);
  const pack = loadPack(dir);
  const results = loadResults(dir);
  const only = flag(args, "shots")?.split(",");
  const { rows, total } = plan(pack, results, only);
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

  const { rows, total } = plan(pack, results, only);
  if (rows.length === 0) {
    console.log("Every shot already has a completed render. Pass --shots a,b to regenerate specific shots.");
    return;
  }
  printPlan(pack, results, rows, total);

  const errors = rows.flatMap(({ shot }) =>
    lintShot(pack, shot).filter((i) => i.level === "error").map((i) => `${shot.id}: ${i.message}`),
  );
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

  for (const { shot, cost } of rows) {
    console.log(`\n[${shot.id}] submitting...`);
    const prompt = compileShot(pack, shot);
    const out = await generate(pack, shot, prompt, renders);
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
      model: pack.model,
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
    const prompt = compileShot(pack, shot);
    const issues = lintShot(pack, shot);
    errors += issues.filter((i) => i.level === "error").length;
    warnings += issues.filter((i) => i.level === "warn").length;
    const words = prompt.split(/\s+/).length;

    md.push(`## ${shot.id} (${shot.duration}s)`, "");
    if (shot.scene) md.push("**Scene**", "", `> ${shot.scene.trim().replace(/\n/g, "\n> ")}`, "");
    md.push(`**Prompt sent to the model** (${words} words)`, "", "```text", prompt, "```", "");
    if (issues.length) md.push("**Checks**", "", ...issues.map((i) => `- ${i.level}: ${i.message}`), "");

    console.log(`${shot.id.padEnd(20)} ${String(words).padStart(3)} words  ${issues.length ? issues.map((i) => `${i.level}: ${i.message}`).join("\n" + " ".repeat(31)) : "ok"}`);
  }
  fs.writeFileSync(path.join(dir, "compiled.md"), md.join("\n"));
  console.log(`\n${errors} error(s), ${warnings} warning(s). Full prompts: projects/${slug}/compiled.md`);
  if (errors) process.exitCode = 1;
}

function hasAudio(file: string): boolean {
  const out = execFileSync("ffprobe", [
    "-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", file,
  ]).toString();
  return out.trim().length > 0;
}

function cmdStitch(slug: string) {
  const dir = projectDir(slug);
  const pack = loadPack(dir);
  const results = loadResults(dir);
  const { w, h } = frameSize(pack.resolution, pack.aspect_ratio);

  const missing = pack.shots.filter((s) => latest(results, s.id)?.status !== "completed");
  if (missing.length) die(`These shots have no completed render yet: ${missing.map((s) => s.id).join(", ")}`);

  const work = path.join(dir, "renders", ".stitch");
  fs.mkdirSync(work, { recursive: true });
  const parts: string[] = [];

  // Normalize each clip to one size, frame rate and audio format so they join cleanly.
  pack.shots.forEach((shot, i) => {
    const src = path.join(dir, latest(results, shot.id)!.file!);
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
  const out = path.join(dir, `${slug}.mp4`);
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

const HELP = `Usage: npm run clip -- <command> <slug> [options]

  new <slug>                      Create projects/<slug>/ from templates
  compile <slug>                  Build each shot's model prompt, check it, write compiled.md
  estimate <slug> [--shots a,b]   Show the cost of the next run, generating nothing
  generate <slug> [--shots a,b] [--yes]
                                  Generate missing shots (or the listed ones).
                                  Paid providers need --yes; without it, a dry run.
  frames <slug> [--shots a,b]     Write a 4-frame contact sheet per shot to review/
  stitch <slug>                   Join the latest render of every shot into <slug>.mp4
  status <slug>                   Show each shot's latest status and spend

Known models: ${knownModels().join(", ")}`;

async function main() {
  const [cmd, slug, ...rest] = process.argv.slice(2);
  if (!cmd || cmd === "help" || cmd === "--help") return console.log(HELP);
  if (!slug) die(`Missing project slug.\n\n${HELP}`);

  switch (cmd) {
    case "new": return cmdNew(slug);
    case "compile": return cmdCompile(slug);
    case "estimate": return cmdEstimate(slug, rest);
    case "generate": return cmdGenerate(slug, rest);
    case "frames": return cmdFrames(slug, rest);
    case "stitch": return cmdStitch(slug);
    case "status": return cmdStatus(slug);
    default: die(`Unknown command "${cmd}".\n\n${HELP}`);
  }
}

main().catch((err) => die(err instanceof Error ? err.message : String(err)));

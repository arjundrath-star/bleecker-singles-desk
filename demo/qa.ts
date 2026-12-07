// QA: renders demo/architecture.html to demo/out/architecture.png, then
// extracts one frame every 2 s from both videos into demo/out/qa/ and
// prints each video's duration and size. Look at every frame after running it.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const OUT = path.join(process.cwd(), "demo", "out");
const QA = path.join(OUT, "qa");

function bin(name: "ffmpeg" | "ffprobe"): string {
  for (const b of [name, path.join(process.env.HOME ?? "", ".local/bin", name)]) {
    try {
      execFileSync(b, ["-version"], { stdio: "ignore" });
      return b;
    } catch {}
  }
  throw new Error(`${name} not found`);
}

async function renderArchitecture() {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.goto("file://" + path.join(process.cwd(), "demo", "architecture.html"), { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(OUT, "architecture.png") });
  await browser.close();
  console.log("Wrote demo/out/architecture.png");
}

function frames(video: string, prefix: string) {
  const file = path.join(OUT, video);
  if (!fs.existsSync(file)) {
    console.log(`Missing ${video}`);
    return;
  }
  const dur = Number(
    execFileSync(bin("ffprobe"), ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).toString().trim(),
  );
  const mb = fs.statSync(file).size / 1e6;
  execFileSync(bin("ffmpeg"), ["-y", "-loglevel", "error", "-i", file, "-vf", "fps=1/2", "-q:v", "3", path.join(QA, `${prefix}-%02d.jpg`)]);
  const n = fs.readdirSync(QA).filter((f) => f.startsWith(prefix + "-")).length;
  const ok = dur >= 58 && dur <= 70 && mb < 40;
  console.log(`${video}: ${dur.toFixed(1)} s, ${mb.toFixed(1)} MB, ${n} frames ${ok ? "" : "  OUT OF RANGE"}`);
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  if (!process.argv.includes("--frames-only")) await renderArchitecture();
  fs.rmSync(QA, { recursive: true, force: true });
  fs.mkdirSync(QA, { recursive: true });
  frames("singles-desk-demo.mp4", "plain");
  frames("singles-desk-demo-captions.mp4", "captions");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

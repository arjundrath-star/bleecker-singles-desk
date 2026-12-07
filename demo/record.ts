// Records the 60 second demo. `npm run record` does everything:
// build, then for each pass (no captions, captions): db:reset, seed, prewarm,
// start the server, drive the storyboard, encode with ffmpeg.
// Flags: --skip-build, --only=plain|captions
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { chromium, type Locator, type Page } from "playwright";

const ROOT = process.cwd();
const OUT = path.join(ROOT, "demo", "out");
const SHOTS = path.join(OUT, "shots");
const SCANS = path.join(ROOT, "demo", "assets", "scans");
const BASE = "http://localhost:3100";
const CHARIZARD = path.join(SCANS, "mega-charizard-x-ex-mep-023-psa9.jpg");
const GENGAR = path.join(SCANS, "mega-gengar-ex-m2a-230-psa9-jp.jpg");
const args = process.argv.slice(2);
const only = args.find((a) => a.startsWith("--only="))?.split("=")[1];

function ffmpegBin(): string {
  for (const b of ["ffmpeg", path.join(process.env.HOME ?? "", ".local/bin/ffmpeg")]) {
    try {
      execFileSync(b, ["-version"], { stdio: "ignore" });
      return b;
    } catch {}
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require("ffmpeg-static") as string;
}

function run(cmd: string, a: string[]) {
  console.log(`$ ${cmd} ${a.join(" ")}`);
  execFileSync(cmd, a, { stdio: "inherit", cwd: ROOT });
}

async function portBusy(): Promise<boolean> {
  try {
    await fetch(BASE, { signal: AbortSignal.timeout(1500) });
    return true;
  } catch {
    return false;
  }
}

async function startServer(): Promise<ChildProcess> {
  if (await portBusy()) throw new Error("Port 3100 is in use. Stop the other server first.");
  const child = spawn("npx", ["next", "start", "-p", "3100"], { cwd: ROOT, detached: true, stdio: "ignore" });
  for (let i = 0; i < 120; i++) {
    try {
      const r = await fetch(BASE, { signal: AbortSignal.timeout(2000) });
      if (r.status === 200) return child;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("Server did not come up on 3100");
}

function stopServer(child: ChildProcess) {
  try {
    process.kill(-child.pid!, "SIGTERM");
  } catch {}
}

// ---------- browser helpers ----------

const CURSOR_SCRIPT = `
(() => {
  if (window.__sdCursor) return;
  window.__sdCursor = true;
  const install = () => {
    const dot = document.createElement('div');
    dot.id = '__sd_cursor';
    Object.assign(dot.style, {
      position: 'fixed', zIndex: '2147483647', pointerEvents: 'none', width: '22px', height: '22px',
      marginLeft: '-11px', marginTop: '-11px', borderRadius: '50%', background: '#fff',
      boxShadow: '0 0 0 3px #141634, 0 2px 8px rgba(0,0,0,0.35)', left: '-100px', top: '-100px',
      transition: 'transform 120ms ease-out',
    });
    document.documentElement.appendChild(dot);
    const saved = JSON.parse(sessionStorage.getItem('__sd_cursor_pos') || 'null');
    if (saved) { dot.style.left = saved.x + 'px'; dot.style.top = saved.y + 'px'; }
    document.addEventListener('mousemove', (e) => {
      dot.style.left = e.clientX + 'px';
      dot.style.top = e.clientY + 'px';
      sessionStorage.setItem('__sd_cursor_pos', JSON.stringify({ x: e.clientX, y: e.clientY }));
    }, true);
    document.addEventListener('mousedown', (e) => {
      dot.style.transform = 'scale(0.8)';
      const r = document.createElement('div');
      Object.assign(r.style, {
        position: 'fixed', zIndex: '2147483646', pointerEvents: 'none', left: e.clientX + 'px', top: e.clientY + 'px',
        width: '18px', height: '18px', marginLeft: '-9px', marginTop: '-9px', borderRadius: '50%',
        border: '3px solid #FF8A3D', opacity: '1', transition: 'all 450ms ease-out',
      });
      document.documentElement.appendChild(r);
      requestAnimationFrame(() => Object.assign(r.style, { width: '64px', height: '64px', marginLeft: '-32px', marginTop: '-32px', opacity: '0' }));
      setTimeout(() => r.remove(), 500);
    }, true);
    document.addEventListener('mouseup', () => { dot.style.transform = 'scale(1)'; }, true);
  };
  if (document.documentElement) install(); else document.addEventListener('DOMContentLoaded', install);
})();
`;

class Director {
  caption: string | null = null;
  mouse = { x: 960, y: 540 };
  constructor(readonly page: Page, readonly captions: boolean) {}

  async applyCaption() {
    if (!this.captions) return;
    await this.page.evaluate((text) => {
      let el = document.getElementById("__sd_caption");
      if (!text) {
        el?.remove();
        return;
      }
      if (!el) {
        el = document.createElement("div");
        el.id = "__sd_caption";
        Object.assign(el.style, {
          position: "fixed", left: "24px", bottom: "24px", zIndex: "2147483600", pointerEvents: "none",
          font: "600 26px var(--font-archivo), Archivo, sans-serif", color: "#fff",
          background: "rgba(20, 22, 52, 0.85)", borderRadius: "10px", padding: "10px 18px",
          border: "1px solid rgba(243, 244, 255, 0.28)",
        });
        document.body.appendChild(el);
      }
      el.textContent = text;
    }, this.caption);
  }

  async setCaption(text: string | null) {
    this.caption = text;
    await this.applyCaption();
  }

  async goto(url: string) {
    await this.page.goto(BASE + url, { waitUntil: "load" });
    await this.page.evaluate(() => document.fonts.ready);
    await this.page.waitForTimeout(150);
    await this.applyCaption();
  }

  async afterNav() {
    await this.page.waitForLoadState("load");
    await this.page.evaluate(() => document.fonts.ready);
    await this.applyCaption();
  }

  async glide(loc: Locator) {
    await loc.scrollIntoViewIfNeeded();
    const b = await loc.boundingBox();
    if (!b) throw new Error("No bounding box");
    const x = b.x + b.width / 2;
    const y = b.y + b.height / 2;
    await this.page.mouse.move(x, y, { steps: 28 });
    this.mouse = { x, y };
  }

  async glideClick(loc: Locator) {
    await this.glide(loc);
    await this.page.waitForTimeout(180);
    await this.page.mouse.down();
    await this.page.waitForTimeout(60);
    await this.page.mouse.up();
  }

  async typeSlow(loc: Locator, text: string) {
    await loc.pressSequentially(text, { delay: 55 });
  }

  async smoothScrollTo(loc: Locator, block: "center" | "start" = "center") {
    await loc.evaluate((el, blk) => el.scrollIntoView({ behavior: "smooth", block: blk as ScrollLogicalPosition }), block);
    await this.page.waitForTimeout(900);
  }

  hold(ms: number) {
    return this.page.waitForTimeout(ms);
  }
}

type Timing = { row: number; caption: string | null; target: number; actual: number };

async function recordPass(captions: boolean): Promise<{ video: string; t0: number; timing: Timing[]; duration: number }> {
  fs.mkdirSync(path.join(OUT, "raw"), { recursive: true });
  fs.mkdirSync(SHOTS, { recursive: true });
  const shots = !captions;
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
    recordVideo: { dir: path.join(OUT, "raw"), size: { width: 1920, height: 1080 } },
  });
  await context.addInitScript(CURSOR_SCRIPT);
  const page = await context.newPage();
  const videoStart = Date.now();
  const d = new Director(page, captions);
  const shot = async (name: string) => {
    if (shots) await page.screenshot({ path: path.join(SHOTS, name) });
  };

  // Look up the demo cards.
  const cardsRes = await fetch(`${BASE}/api/cards`);
  const { cards } = (await cardsRes.json()) as { cards: { id: number; sku: string; name: string; handle: string }[] };
  const gengar = cards.find((c) => c.name === "Mega Gengar ex")!;
  const emolga = cards.find((c) => c.name === "Emolga")!;

  await d.goto("/");
  await page.mouse.move(700, 540);
  await d.setCaption("Scan to list");
  await page.waitForTimeout(300);
  const t0 = (Date.now() - videoStart) / 1000;
  const timing: Timing[] = [];
  const mark = (row: number, target: number) =>
    timing.push({ row, caption: d.caption, target, actual: Math.round(((Date.now() - videoStart) / 1000 - t0) * 10) / 10 });

  // Row 0: inventory
  mark(0, 0);
  await shot("01-inventory.png");
  await d.hold(2100);
  await d.glideClick(page.getByRole("link", { name: "Scan", exact: true }));
  await page.waitForURL("**/scan");
  await d.afterNav();

  // Row 1: scan to list
  mark(1, 4);
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    d.glideClick(page.getByRole("button", { name: "Choose photo" })),
  ]);
  await chooser.setFiles(CHARIZARD);
  await page.getByTestId("price-panel").waitFor({ timeout: 120_000 });
  await d.hold(900);
  await shot("02-scan-callouts.png");
  await d.glide(page.getByAltText("Card photo"));
  await d.hold(1700);
  await d.smoothScrollTo(page.getByTestId("price-panel"), "start");
  await d.glide(page.getByText("Suggested price", { exact: true }));
  await shot("03-scan-price.png");
  await d.hold(2000);
  await d.glideClick(page.getByTestId("store-select"));
  await page.getByTestId("store-select").selectOption("WV");
  await d.glideClick(page.getByTestId("slot-input"));
  await d.typeSlow(page.getByTestId("slot-input"), "Case B, slot 14");
  await d.glideClick(page.getByRole("button", { name: "List on Shopify" }));
  await page.getByTestId("listed").waitFor();
  await d.hold(300);
  await shot("04-listed.png");
  await d.hold(1300);

  // Row 2: storefront
  await d.setCaption("Availability guard");
  mark(2, 22);
  await d.glideClick(page.getByRole("link", { name: "View on online store" }));
  await page.waitForURL("**/store/**");
  await d.afterNav();
  const productUrl = new URL(page.url()).pathname;
  await d.glide(page.getByRole("button", { name: "Add to cart" }));
  await shot("05-store-live.png");
  await d.hold(2000);

  // Row 3: POS sale, storefront flips to sold out, feed line
  mark(3, 27);
  const charizardSku = (await (await fetch(`${BASE}/api/cards`)).json()).cards.find((c: { name: string }) => c.name === "Mega Charizard X ex").sku;
  await d.goto(`/sim?sku=${charizardSku}`);
  await d.hold(200);
  await d.glideClick(page.getByRole("button", { name: "Charge" }));
  await page.getByText(/^Charged /).waitFor();
  await d.hold(800);
  await d.goto(productUrl);
  await d.glide(page.getByRole("button", { name: "Sold out" }));
  await d.hold(300);
  await shot("06-sold-out.png");
  await d.hold(1100);
  await d.goto("/");
  await d.glide(page.locator("tr").filter({ hasText: "Mega Charizard X ex" }).locator("td").nth(5));
  await d.hold(2200);

  // Row 4: online order, toast, pull ticket
  mark(4, 38);
  await d.goto(`/sim?online=${gengar.sku}`);
  await d.hold(200);
  await d.glideClick(page.getByRole("button", { name: "Place order" }));
  await page.getByText(/^Pull now:/).waitFor({ timeout: 5000 });
  await d.hold(1500);
  await d.glideClick(page.getByRole("link", { name: "Open pull tickets" }));
  await page.waitForURL("**/tickets");
  await d.afterNav();
  await d.glide(page.getByRole("button", { name: "Mark pulled" }));
  await shot("07-pull-ticket.png");
  await d.hold(1000);
  await d.glideClick(page.getByRole("button", { name: "Mark pulled" }));
  await page.getByText("Marked pulled").waitFor();
  await d.hold(700);

  // Row 5: price watch
  await d.setCaption("Price watch");
  mark(5, 46);
  await d.goto("/watch");
  const row = page.locator(`[data-sku="${emolga.sku}"]`);
  await d.hold(200);
  await d.smoothScrollTo(row, "center");
  const needsManager = (await row.getByText("Manager approval needed").count()) > 0;
  if (needsManager) {
    await d.glideClick(page.getByRole("button", { name: "Manager" }));
    await d.hold(1500);
  }
  await d.glide(row.getByText("Live", { exact: true }));
  await shot("08-price-watch.png");
  await d.hold(2600);
  await d.glideClick(row.getByRole("button", { name: "Approve price" }));
  await row.getByText(/^Price approved:/).waitFor();
  await d.glide(row.getByText("Suggested", { exact: true }));
  await d.hold(1100);

  // Row 6: inventory with the full activity feed
  await d.setCaption(null);
  mark(6, 56);
  await d.goto("/");
  await d.glide(page.getByRole("heading", { name: "Activity" }));
  await d.hold(3400);
  const duration = (Date.now() - videoStart) / 1000 - t0;

  const video = page.video()!;
  await context.close();
  const file = await video.path();

  // 02b: separate scan of the Japanese slab, outside the video.
  if (shots) {
    const ctx2 = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const p2 = await ctx2.newPage();
    await p2.goto(`${BASE}/scan`, { waitUntil: "networkidle" });
    const [ch] = await Promise.all([p2.waitForEvent("filechooser"), p2.getByRole("button", { name: "Choose photo" }).click()]);
    await ch.setFiles(GENGAR);
    await p2.getByTestId("price-panel").waitFor({ timeout: 120_000 });
    await p2.waitForTimeout(1500);
    await p2.screenshot({ path: path.join(SHOTS, "02b-scan-japanese.png") });
    await ctx2.close();
  }
  await browser.close();
  return { video: file, t0, timing, duration };
}

function encode(raw: string, t0: number, out: string) {
  run(ffmpegBin(), [
    "-y", "-loglevel", "error", "-ss", t0.toFixed(2), "-i", raw, "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
    "-pix_fmt", "yuv420p", "-r", "30", "-movflags", "+faststart", "-an", out,
  ]);
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  if (!args.includes("--skip-build")) run("npm", ["run", "build"]);
  const passes: { captions: boolean; out: string }[] = [
    { captions: false, out: "singles-desk-demo.mp4" },
    { captions: true, out: "singles-desk-demo-captions.mp4" },
  ].filter((p) => !only || (only === "captions") === p.captions);

  const timingAll: Record<string, unknown> = {};
  for (const pass of passes) {
    run("npm", ["run", "db:reset"]);
    run("npm", ["run", "seed"]);
    run("npm", ["run", "prewarm"]);
    const server = await startServer();
    try {
      const r = await recordPass(pass.captions);
      encode(r.video, r.t0, path.join(OUT, pass.out));
      timingAll[pass.out] = { duration_seconds: Math.round(r.duration * 10) / 10, rows: r.timing };
      console.log(`${pass.out}: ${r.duration.toFixed(1)} s`);
      if (!pass.captions) {
        run(ffmpegBin(), ["-y", "-loglevel", "error", "-i", path.join(OUT, pass.out), "-frames:v", "1", path.join(OUT, "poster.png")]);
      }
    } finally {
      stopServer(server);
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  const timingFile = path.join(OUT, "timing.json");
  const prev = fs.existsSync(timingFile) ? JSON.parse(fs.readFileSync(timingFile, "utf8")) : {};
  fs.writeFileSync(timingFile, JSON.stringify({ ...prev, ...timingAll }, null, 2) + "\n");
  console.log(JSON.stringify(timingAll, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

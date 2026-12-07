// Records the 60 second demo. `npm run record` does everything:
// build, db:reset, seed, prewarm, start the server, drive the storyboard once at
// 1600x900, then composite it into a 1920x1080 browser frame with ffmpeg.
// Flags: --skip-build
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
const VW = 1600, VH = 900;
const LIVE = process.env.SHOPIFY_MODE === "live";
function shopDomainEnv(): string {
  const s = (process.env.SHOPIFY_SHOP ?? "").replace(/^https?:\/\//, "").replace(/\/$/, "");
  return s.includes(".") ? s : `${s}.myshopify.com`;
}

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

function run(cmd: string, a: string[], env: Record<string, string> = {}) {
  console.log(`$ ${cmd} ${a.join(" ")}`);
  execFileSync(cmd, a, { stdio: "inherit", cwd: ROOT, env: { ...process.env, ...env } });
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

// macOS-style arrow, hotspot at the tip (top-left of the SVG). Click: 16px ring fading over 250 ms.
const CURSOR_SCRIPT = `
(() => {
  if (window.__sdCursor) return;
  window.__sdCursor = true;
  const install = () => {
    const c = document.createElement('div');
    c.id = '__sd_cursor';
    c.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M2 1.5 L2 19.5 L6.6 15.3 L9.6 22 L12.9 20.6 L9.9 14 L16.2 14 Z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    Object.assign(c.style, {
      position: 'fixed', zIndex: '2147483647', pointerEvents: 'none', width: '24px', height: '24px',
      marginLeft: '-2px', marginTop: '-1.5px', left: '-100px', top: '-100px',
      filter: 'drop-shadow(0 1px 1.5px rgba(0,0,0,0.35))',
    });
    document.documentElement.appendChild(c);
    const saved = JSON.parse(sessionStorage.getItem('__sd_cursor_pos') || 'null');
    if (saved) { c.style.left = saved.x + 'px'; c.style.top = saved.y + 'px'; }
    document.addEventListener('mousemove', (e) => {
      c.style.left = e.clientX + 'px';
      c.style.top = e.clientY + 'px';
      sessionStorage.setItem('__sd_cursor_pos', JSON.stringify({ x: e.clientX, y: e.clientY }));
    }, true);
    document.addEventListener('mousedown', (e) => {
      const r = document.createElement('div');
      Object.assign(r.style, {
        position: 'fixed', zIndex: '2147483646', pointerEvents: 'none', left: e.clientX + 'px', top: e.clientY + 'px',
        width: '16px', height: '16px', marginLeft: '-8px', marginTop: '-8px', borderRadius: '50%',
        border: '2px solid rgba(17,17,17,0.55)', opacity: '1', transition: 'all 250ms ease-out',
      });
      document.documentElement.appendChild(r);
      requestAnimationFrame(() => Object.assign(r.style, { width: '30px', height: '30px', marginLeft: '-15px', marginTop: '-15px', opacity: '0' }));
      setTimeout(() => r.remove(), 300);
    }, true);
  };
  if (document.documentElement) install(); else document.addEventListener('DOMContentLoaded', install);
})();
`;

class Director {
  mouse = { x: 800, y: 450 };
  constructor(readonly page: Page) {}

  async goto(url: string) {
    await this.page.goto(url.startsWith("http") ? url : BASE + url, { waitUntil: "load" });
    await this.page.evaluate(() => document.fonts.ready);
    await this.page.waitForTimeout(150);
  }

  async afterNav() {
    await this.page.waitForLoadState("load");
    await this.page.evaluate(() => document.fonts.ready);
  }

  async glide(loc: Locator) {
    await loc.scrollIntoViewIfNeeded();
    const b = await loc.boundingBox();
    if (!b) throw new Error("No bounding box");
    // Tip lands in the lower right of the target; the arrow body trails down-right, off the label text.
    const x = b.x + Math.min(b.width - 6, Math.max(b.width * 0.86, b.width - 28));
    const y = b.y + Math.min(b.height - 3, b.height * 0.82);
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

type Timing = { row: number; target: number; actual: number };
type UrlMark = { at: number; url: string };

async function recordPass(): Promise<{ video: string; t0: number; timing: Timing[]; urls: UrlMark[]; duration: number }> {
  fs.mkdirSync(path.join(OUT, "raw"), { recursive: true });
  fs.mkdirSync(SHOTS, { recursive: true });
  const shots = true;
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: VW, height: VH },
    deviceScaleFactor: 1,
    recordVideo: { dir: path.join(OUT, "raw"), size: { width: VW, height: VH } },
  });
  await context.addInitScript(CURSOR_SCRIPT);
  const page = await context.newPage();
  const videoStart = Date.now();
  const d = new Director(page);
  const urls: UrlMark[] = [];
  const loads: number[] = [];
  page.on("framenavigated", (f) => {
    if (f === page.mainFrame()) urls.push({ at: (Date.now() - videoStart) / 1000, url: f.url() });
  });
  // Full page loads repaint later than the navigation event; the URL pill waits for DOMContentLoaded
  // (the load event trails first paint by ~0.8 s on the Shopify storefront).
  page.on("domcontentloaded", () => loads.push((Date.now() - videoStart) / 1000));
  const shot = async (name: string) => {
    if (shots) await page.screenshot({ path: path.join(SHOTS, name) });
  };

  // Look up the demo cards.
  const cardsRes = await fetch(`${BASE}/api/cards`);
  const { cards } = (await cardsRes.json()) as { cards: { id: number; sku: string; name: string; handle: string }[] };
  const gengar = cards.find((c) => c.name === "Mega Gengar ex")!;
  const emolga = cards.find((c) => c.name === "Emolga")!;

  // Off camera: log into the password-protected storefront in live mode.
  if (LIVE) {
    const domain = shopDomainEnv();
    await page.goto(`https://${domain}/password`, { waitUntil: "load" });
    const pw = page.locator('input[type="password"]').first();
    if (await pw.count()) {
      if (!(await pw.isVisible())) await page.getByRole("button", { name: /password/i }).first().click().catch(() => {});
      await pw.fill(process.env.SHOPIFY_STOREFRONT_PASSWORD ?? "");
      await pw.press("Enter");
      await page.waitForLoadState("load");
    }
    await page.goto(`https://${domain}/products/${emolga.handle}`, { waitUntil: "load" });
  }
  // Off camera: warm every route once.
  for (const r of ["/scan", "/watch", "/tickets", "/sim", "/store", `/store/${emolga.handle}`]) await d.goto(r);
  await d.goto("/");
  await page.mouse.move(130, 700); // empty sidebar space, off any text
  await page.waitForTimeout(300);
  const t0 = (Date.now() - videoStart) / 1000;
  const timing: Timing[] = [];
  const mark = (row: number, target: number) =>
    timing.push({ row, target, actual: Math.round(((Date.now() - videoStart) / 1000 - t0) * 10) / 10 });

  // Row 0: inventory
  mark(0, 0);
  await shot("01-inventory.png");
  await d.hold(2100);
  await d.glideClick(page.getByRole("link", { name: "Scan to list" }));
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
  mark(2, 22);
  await d.glideClick(page.getByRole("link", { name: "View on online store" }));
  await page.waitForURL(/\/(store|products)\//);
  await d.afterNav();
  const productUrl = LIVE ? page.url() : new URL(page.url()).pathname;
  await d.glide(page.locator("button:visible", { hasText: /^\s*Add to cart\s*$/i }).first());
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
  if (LIVE) {
    // Stay on the Charged screen until the real storefront reports the card unavailable.
    for (let i = 0; i < 30; i++) {
      try {
        const r = await page.request.get(`${productUrl}.js`);
        if (r.ok() && (await r.json()).available === false) break;
      } catch {}
      await d.hold(500);
    }
  }
  await d.goto(productUrl);
  const soldOut = page.locator("button:visible", { hasText: /^\s*Sold out\s*$/i }).first();
  // The real storefront has no live polling: reload until Shopify shows the sale (a few seconds at most).
  for (let i = 0; LIVE && i < 12 && !(await soldOut.count()); i++) {
    await d.hold(800);
    await d.goto(productUrl);
  }
  await d.glide(soldOut);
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
  mark(5, 46);
  await d.goto("/watch");
  const row = page.locator(`[data-sku="${emolga.sku}"]`);
  await d.hold(200);
  if (!(await row.isVisible())) {
    await d.glideClick(page.getByRole("tab", { name: /^Aging/ }));
    await d.hold(700);
  }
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
  await d.glide(row.locator('[data-col="suggested"]'));
  await d.hold(1100);

  // Row 6: inventory with the full activity feed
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
    const ctx2 = await browser.newContext({ viewport: { width: VW, height: VH } });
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
  // Shift each full-page navigation to its load event so the pill matches what is painted.
  const adjusted = urls.map((u, i) => {
    const next = urls[i + 1]?.at ?? Infinity;
    const load = loads.find((l) => l >= u.at && l < next && l - u.at < 6);
    return load === undefined ? u : { ...u, at: load + 0.1 };
  });
  return { video: file, t0, timing, urls: adjusted, duration };
}

// ---------- composite ----------

const WIN = { x: 160, y: 114, bar: 36 };

async function renderPng(html: string, out: string, transparent: boolean) {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  await p.setContent(html);
  await p.screenshot({ path: out, omitBackground: transparent });
  await b.close();
}

async function buildFramePngs(dir: string, texts: string[]) {
  const bg = "linear-gradient(180deg, #EEF0F4 0%, #E6F0E9 100%)";
  await renderPng(`<html><body style="margin:0;width:1920px;height:1080px;background:${bg}"></body></html>`, path.join(dir, "bg.png"), false);
  const r = 14, vy = WIN.y + WIN.bar, bottom = vy + VH;
  const corner = (side: "left" | "right") =>
    `<div style="position:absolute;top:${bottom - r}px;${side}:${side === "left" ? WIN.x : 1920 - WIN.x - VW}px;width:${r}px;height:${r}px;background:radial-gradient(circle at top ${side === "left" ? "right" : "left"}, transparent ${r - 0.5}px, #E6F0E9 ${r}px)"></div>`;
  const dot = (c: string) => `<span style="width:12px;height:12px;border-radius:50%;background:${c};display:inline-block"></span>`;
  const html = `<html><body style="margin:0;width:1920px;height:1080px;background:transparent;position:relative;overflow:hidden">
    <div style="position:absolute;left:${WIN.x}px;top:${WIN.y}px;width:${VW}px;height:${VH + WIN.bar}px;border-radius:${r}px;box-shadow:0 24px 60px rgba(16,24,40,.16),0 4px 14px rgba(16,24,40,.08),0 0 0 1px rgba(16,24,40,.08)"></div>
    <div style="position:absolute;left:${WIN.x}px;top:${WIN.y}px;width:${VW}px;height:${WIN.bar}px;background:#FFFFFF;border-radius:${r}px ${r}px 0 0;border-bottom:1px solid #E5E7EB;box-sizing:border-box;display:flex;align-items:center;gap:8px;padding-left:16px">
      ${dot("#D1D5DB")}${dot("#D1D5DB")}${dot("#D1D5DB")}
      <div style="position:absolute;left:50%;top:6px;transform:translateX(-50%);width:560px;height:24px;border-radius:8px;background:#F3F4F6;font:500 13.5px Inter,system-ui,sans-serif;color:#4B5563;display:flex;align-items:center;justify-content:center;white-space:nowrap;overflow:hidden">__URL__</div>
    </div>
    ${corner("left")}${corner("right")}
  </body></html>`;
  for (let i = 0; i < texts.length; i++) {
    const safe = texts[i].replace(/&/g, "&amp;").replace(/</g, "&lt;");
    await renderPng(html.replace("__URL__", safe), path.join(dir, `frame-${i}.png`), true);
  }
}

function displayUrl(u: string): string {
  const url = new URL(u);
  if (url.hostname === "localhost") return `singlesdesk.app${url.pathname === "/" ? "" : url.pathname}`;
  return `${url.hostname}${url.pathname}`;
}

function urlSegments(t0: number, duration: number, urls: UrlMark[]) {
  const segs: { a: number; b: number; text: string }[] = [];
  const marks = urls.map((m) => ({ t: Math.max(0, m.at - t0), text: displayUrl(m.url) })).sort((x, y) => x.t - y.t);
  for (let i = 0; i < marks.length; i++) {
    const a = marks[i].t, b = i + 1 < marks.length ? marks[i + 1].t : duration + 5;
    if (b - a <= 0.01) continue;
    const prev = segs[segs.length - 1];
    if (prev && prev.text === marks[i].text) prev.b = b;
    else segs.push({ a, b, text: marks[i].text });
  }
  return segs;
}

// The installed ffmpeg has no drawtext (no freetype), so the URL text is baked into
// one frame PNG per segment and switched with timed overlays.
async function composite(raw: string, t0: number, duration: number, urls: UrlMark[], out: string, dir: string) {
  const segs = urlSegments(t0, duration, urls);
  await buildFramePngs(dir, segs.map((s) => s.text));
  const inputs: string[] = ["-loop", "1", "-framerate", "30", "-i", path.join(dir, "bg.png"), "-ss", t0.toFixed(2), "-i", raw];
  segs.forEach((_, i) => inputs.push("-loop", "1", "-framerate", "30", "-i", path.join(dir, `frame-${i}.png`)));
  const filters: string[] = [`[0:v][1:v]overlay=${WIN.x}:${WIN.y + WIN.bar}:shortest=1[a]`];
  let last = "a";
  segs.forEach((s, i) => {
    const next = `f${i}`;
    const a = i === 0 ? 0 : s.a, b = i === segs.length - 1 ? duration + 5 : s.b;
    filters.push(`[${last}][${i + 2}:v]overlay=0:0:shortest=1:enable='between(t,${a.toFixed(2)},${b.toFixed(2)})'[${next}]`);
    last = next;
  });
  run(ffmpegBin(), [
    "-y", "-loglevel", "error", ...inputs,
    "-filter_complex", filters.join(";"), "-map", `[${last}]`,
    "-t", duration.toFixed(2), "-r", "30", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", out,
  ]);
  return segs;
}

async function finish(rec: { video: string; t0: number; duration: number; timing: Timing[]; urls: UrlMark[] }) {
  const out = "singles-desk-demo.mp4";
  const work = path.join(OUT, "composite");
  fs.mkdirSync(work, { recursive: true });
  const segs = await composite(rec.video, rec.t0, rec.duration, rec.urls, path.join(OUT, out), work);
  const timing = { [out]: { duration_seconds: Math.round(rec.duration * 10) / 10, rows: rec.timing, urls: segs } };
  fs.writeFileSync(path.join(OUT, "timing.json"), JSON.stringify(timing, null, 2) + "\n");
  run(ffmpegBin(), ["-y", "-loglevel", "error", "-ss", "1", "-i", path.join(OUT, out), "-frames:v", "1", path.join(OUT, "poster.png")]);
  console.log(JSON.stringify(timing, null, 2));
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const recFile = path.join(OUT, "composite", "recording.json");
  if (args.includes("--composite-only")) return finish(JSON.parse(fs.readFileSync(recFile, "utf8")));
  if (!args.includes("--skip-build")) run("npm", ["run", "build"]);
  const legacy = path.join(OUT, "singles-desk-demo-captions.mp4");
  if (fs.existsSync(legacy)) fs.rmSync(legacy);
  // Seed always runs against the mock gateway; in live mode shopify:setup then links every
  // seeded card to its Shopify product by handle and resets quantities.
  run("npm", ["run", "db:reset"], { SHOPIFY_MODE: "mock" });
  run("npm", ["run", "seed"], { SHOPIFY_MODE: "mock" });
  run("npm", ["run", "prewarm"], { SHOPIFY_MODE: "mock" });
  if (LIVE) {
    run("npm", ["run", "shopify:setup"]);
    run("npx", ["tsx", "scripts/shopify-clean-demo.ts"]);
  }
  const server = await startServer();
  let rec;
  try {
    rec = await recordPass();
  } finally {
    stopServer(server);
  }
  fs.mkdirSync(path.dirname(recFile), { recursive: true });
  fs.writeFileSync(recFile, JSON.stringify(rec, null, 2));
  await finish(rec);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

import { judge } from "../judge/line.js";
import { Problem } from "./chrome.js";
import * as inpage from "./inpage.js";
import { openPng } from "./png.js";

/** @typedef {import("./inpage.js").Found} Found */
/** @typedef {import("../judge/verdict.js").Sight} Sight */
/** @typedef {{ share: number, picture: string, boxes: { text: string, hard: boolean, x: number, y: number, w: number, h: number }[] }} Stop picture is a base64 JPEG */
/** @typedef {{ size: Size, sights: Sight[][], stops: Stop[], screens: number }} Reading */
/** @typedef {{ name: string, width: number, height: number, phone: boolean }} Size */

/** @type {Record<"computer" | "phone", Size>} */
export const SIZES = {
  computer: { name: "computer", width: 1280, height: 800, phone: false },
  phone: { name: "phone", width: 390, height: 844, phone: true },
};
const MOST_STOPS = 60;

/** @typedef {{ stops?: number, wait?: number, quality?: number, onStop?: (done: number, all: number) => void }} Options */

/**
 * Scrolls through one page at one size and judges every line of text at every stop.
 * It only opens and scrolls: no clicks, no typing.
 * @param {import("./chrome.js").Tab} tab @param {string} url @param {Size} size
 * @param {Options} [options]
 * @returns {Promise<Reading>}
 */
export async function readPage(tab, url, size, options = {}) {
  const { evaluate, run, far, count } = await open(tab, url, size, false, options), { onStop, quality = 55 } = options;
  /** @type {Sight[][]} */
  const sights = [];
  /** @type {Stop[]} */
  const stops = [];
  for (let i = 0; i < count; i++) {
    const share = count === 1 ? 0 : i / (count - 1);
    await run(inpage.scrollTo, share);
    const earlier = await settle(run);
    await run(inpage.frames, 6, 100, 2000);
    await evaluate("__stillreads.hold(true)");
    await tab.send("Animation.setPlaybackRate", { playbackRate: 0 });
    try {
      await run(inpage.paint, "plain");
      const found = await run(inpage.words);
      const seen = await shoot(tab), picture = await tab.send("Page.captureScreenshot", { format: "jpeg", quality });
      await run(inpage.paint, "none");
      const bare = await shoot(tab);
      await run(inpage.paint, "loud");
      const loud = await shoot(tab);
      /** @type {Stop} */
      const stop = { share, picture: picture.data, boxes: [] };
      sights.push(found.map((f) => {
        const sight = look(f, earlier.get(f.id), seen, bare, loud);
        if (sight.state === "ok") for (const r of f.rows) stop.boxes.push({ text: f.text, hard: sight.hard, x: r.x, y: r.y, w: r.right - r.x, h: r.bottom - r.y });
        return sight;
      }));
      stops.push(stop);
    } finally {
      await run(inpage.paint, "back");
      await tab.send("Animation.setPlaybackRate", { playbackRate: 1 });
      await evaluate("__stillreads.hold(false)");
    }
    onStop?.(i + 1, count);
  }
  return { size, sights, stops, screens: far };
}

/**
 * Which texts show up for people who ask for less motion. Takes no pictures, so it can stop
 * three times as often: a text shown only briefly must not be called missing.
 * @param {import("./chrome.js").Tab} tab @param {string} url @param {Size} size @param {Options} [options]
 * @returns {Promise<string[]>}
 */
export async function readStill(tab, url, size, options = {}) {
  const { run, count } = await open(tab, url, size, true, options), many = count === 1 ? 1 : (count - 1) * 3 + 1;
  const seen = new Set();
  for (let i = 0; i < many; i++) {
    await run(inpage.scrollTo, many === 1 ? 0 : i / (many - 1));
    await run(inpage.frames, 10, i ? 200 : 1200, 2000);
    for (const f of await run(inpage.words)) if (f.how !== "plain" || f.rows.some((r) => r.alpha >= 0.5)) seen.add(f.text);
    options.onStop?.(i + 1, many);
  }
  return [...seen];
}

/** Opens the page and works out where to stop. @param {import("./chrome.js").Tab} tab @param {string} url @param {Size} size @param {boolean} still @param {Options} options */
async function open(tab, url, size, still, { stops: asked, wait = 0 }) {
  /** @param {string} expression */
  const evaluate = async (expression) => {
    const r = await tab.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const help = inpage.helpers.map(String).join("\n");
  /** @template {(...a: any[]) => any} F @param {F} does @param {Parameters<F>} args @returns {Promise<Awaited<ReturnType<F>>>} */
  const run = (does, ...args) => evaluate(`(() => { ${help}\nreturn (${does})(${args.map((a) => JSON.stringify(a)).join(",")}) })()`);

  tab.on("Page.javascriptDialogOpening", () => { tab.send("Page.handleJavaScriptDialog", { accept: false }).catch(() => {}); });
  await tab.send("Page.enable");
  await tab.send("Animation.enable");
  await tab.send("Emulation.setDeviceMetricsOverride", { width: size.width, height: size.height, deviceScaleFactor: 1, mobile: size.phone });
  if (size.phone) await tab.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await tab.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: still ? "reduce" : "no-preference" }] });
  await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: `(${inpage.before})()` });
  const { errorText } = await tab.send("Page.navigate", { url });
  if (errorText) throw new Problem(`Could not open ${url} (${errorText}).`);
  const { status, complete } = await run(inpage.loaded);
  if (status >= 400) throw new Problem(`${url} answered with error ${status}, so there is no page to check.`);
  if (!complete) throw new Problem(`${url} was still loading after 30 seconds.`);
  if (wait) await new Promise((ok) => setTimeout(ok, wait * 1000));

  const far = await run(inpage.screens);
  const count = far < 0.01 ? 1 : asked ?? Math.min(MOST_STOPS, Math.max(5, Math.ceil(far * 2) + 1));
  return { evaluate, run, far, count };
}

/** Waits until the words stop moving, for up to 3 seconds, and says where they were. @param {(does: any, ...args: any[]) => Promise<any>} run @returns {Promise<Map<string, Found>>} */
async function settle(run) {
  // Many pages ease towards the scroll place, one drawn frame at a time.
  await run(inpage.frames, 40, 600, 4000);
  let was = new Map();
  for (let i = 0; i < 12; i++) {
    /** @type {Map<string, Found>} */
    const now = new Map((await run(inpage.words)).map((/** @type {Found} */ f) => [f.id, f]));
    if (now.size === was.size && [...now].every(([id, f]) => same(f, was.get(id)))) return now;
    was = now;
    await run(inpage.frames, 6, 200, 1000);
  }
  return was;
}

/** @param {Found} a @param {Found | undefined} b */
function same(a, b) {
  return b !== undefined && a.rows.length === b.rows.length && a.rows.every((r, i) => {
    const q = b.rows[i];
    return Math.abs(r.x - q.x) < 1.5 && Math.abs(r.y - q.y) < 1.5 && Math.abs(r.alpha - q.alpha) < 0.02;
  });
}

/** @param {Found} f @param {Found | undefined} earlier @param {import("../judge/line.js").Picture} seen @param {import("../judge/line.js").Picture} bare @param {import("../judge/line.js").Picture} loud @returns {Sight} */
function look(f, earlier, seen, bare, loud) {
  const alpha = Math.max(...f.rows.map((r) => r.alpha));
  const sight = (/** @type {Sight["state"]} */ state, hard = false, ratio = 0, need = 0) => ({ id: f.id, text: f.text, alpha, state, hard, ratio, need });
  if (f.how !== "plain") return sight(f.how);
  const judged = f.rows.map((r) => judge(r, seen, bare, loud)), ok = judged.filter((j) => j.state === "ok");
  if (!ok.length) {
    const other = judged.find((j) => j.state !== "covered");
    if (other) return sight(/** @type {Sight["state"]} */ (other.state));
    // The page says these letters are in front, but they did not change colour: do not guess.
    return sight(f.rows.some((r) => r.onTop) ? "other-colour" : "covered");
  }
  if (!same(f, earlier)) return sight("moving");
  const worst = ok.reduce((a, b) => (Number(b.hard) - Number(a.hard) || a.ratio / a.need - b.ratio / b.need) > 0 ? b : a);
  return sight("ok", worst.hard, worst.ratio, worst.need);
}

/** @param {import("./chrome.js").Tab} tab */
async function shoot(tab) {
  const { data } = await tab.send("Page.captureScreenshot", { format: "png", optimizeForSpeed: true });
  return openPng(Buffer.from(data, "base64"));
}

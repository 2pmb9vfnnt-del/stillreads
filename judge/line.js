import { light, need, ratio } from "./contrast.js";

/** @typedef {{ w: number, h: number, n: number, px: Uint8Array }} Picture */
/** @typedef {{ x: number, y: number, right: number, bottom: number, size: number, bold: boolean, colour: [number, number, number], alpha: number }} Line */
/** @typedef {{ state: "ok" | "covered" | "other-colour" | "unsteady", hard: boolean, ratio: number, need: number }} Judged */

/** The colour the letters are painted in for the picture that shows where they are. */
export const LOUD = [255, 0, 255];
/** How far from a letter the background still matters, in pixels. */
const NEAR = 2;

/**
 * Is this line hard to read? Looks only at the pixels right around the letters.
 * @param {Line} line
 * @param {Picture} seen the page as it is
 * @param {Picture} bare the same moment without letters
 * @param {Picture} loud the same moment with the letters in LOUD
 * @returns {Judged}
 */
export function judge(line, seen, bare, loud) {
  const limit = need(line.size, line.bold);
  const x0 = Math.max(0, Math.floor(line.x) - NEAR), y0 = Math.max(0, Math.floor(line.y) - NEAR);
  const x1 = Math.min(bare.w, Math.ceil(line.right) + NEAR), y1 = Math.min(bare.h, Math.ceil(line.bottom) + NEAR);
  const w = x1 - x0, h = y1 - y0;
  /** @type {Judged} */
  const covered = { state: "covered", hard: false, ratio: 0, need: limit };
  if (w < 3 || h < 3) return covered;

  // How much of each pixel is letter, 0 to 1.
  const ink = new Float32Array(w * h);
  let letters = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = ((y + y0) * bare.w + x + x0) * bare.n;
    let dot = 0, all = 0;
    for (let k = 0; k < 3; k++) {
      const away = LOUD[k] - bare.px[i + k];
      dot += (loud.px[i + k] - bare.px[i + k]) * away;
      all += away * away;
    }
    const v = all < 900 ? 0 : dot / all / line.alpha;
    ink[y * w + x] = v;
    if (v > 0.4) letters++;
  }
  if (letters < 6) return covered;

  // Do the letters really have the colour the page says? Blending and overlays can change it.
  // And did the background hold still between the pictures?
  const off = [];
  let calm = 0, changed = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = ink[y * w + x], i = ((y + y0) * bare.w + x + x0) * bare.n;
    if (Math.abs(v) < 0.02) {
      calm++;
      if (Math.abs(seen.px[i] - bare.px[i]) + Math.abs(seen.px[i + 1] - bare.px[i + 1]) + Math.abs(seen.px[i + 2] - bare.px[i + 2]) > 60) changed++;
    }
    if (v < 0.95) continue;
    let d = 0;
    for (let k = 0; k < 3; k++) d += Math.abs(seen.px[i + k] - (line.colour[k] * line.alpha + bare.px[i + k] * (1 - line.alpha)));
    off.push(d);
  }
  if (changed > calm * 0.15) return { ...covered, state: "unsteady" };
  if (off.length >= 8 && middle(off) > 60) return { ...covered, state: "other-colour" };

  // The pixels next to the letters, in pieces about one letter wide.
  const wide = Math.max(8, line.size), pieces = Array.from({ length: Math.ceil(w / wide) }, () => /** @type {number[]} */ ([]));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (ink[y * w + x] > 0.25 || !nextToLetter(ink, w, h, x, y)) continue;
    const i = ((y + y0) * bare.w + x + x0) * bare.n, [r, g, b] = [bare.px[i], bare.px[i + 1], bare.px[i + 2]], a = line.alpha;
    const text = light(line.colour[0] * a + r * (1 - a), line.colour[1] * a + g * (1 - a), line.colour[2] * a + b * (1 - a));
    pieces[Math.floor(x / wide)].push(ratio(text, light(r, g, b)));
  }
  const used = pieces.filter((p) => p.length >= 6);
  if (!used.length) return covered;
  const middles = used.map(middle), low = middles.map((m) => m < limit);
  // One narrow thing behind one letter does not stop anyone reading. Two pieces in a row do.
  const hard = low.some((v, i) => v && low[i + 1]) || low.filter(Boolean).length * 2 >= low.length;
  return { state: "ok", hard, ratio: Math.min(...middles), need: limit };
}

/** @param {Float32Array} ink @param {number} w @param {number} h @param {number} x @param {number} y */
function nextToLetter(ink, w, h, x, y) {
  for (let j = Math.max(0, y - NEAR); j <= Math.min(h - 1, y + NEAR); j++)
    for (let i = Math.max(0, x - NEAR); i <= Math.min(w - 1, x + NEAR); i++) if (ink[j * w + i] > 0.4) return true;
  return false;
}
/** @param {number[]} a */
function middle(a) { return [...a].sort((p, q) => p - q)[a.length >> 1]; }

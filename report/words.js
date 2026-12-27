import { worstFirst } from "../judge/verdict.js";

/** @typedef {import("../judge/verdict.js").Verdict} Verdict */
/** @typedef {{ name: string, width: number, stops: number, screens: number, verdicts: Verdict[], accepted: { text: string, why: string }[] }} Result one size of the page */

/** @type {Record<import("../judge/verdict.js").Why, string>} */
export const WHY = {
  moving: "never stood still",
  fading: "never came to rest",
  filled: "letters filled with a picture or gradient",
  mixed: "letters blended with what is behind them",
  "other-colour": "drawn in another colour than the page says, or partly covered",
  unsteady: "the picture behind would not hold still",
  frame: "a page inside your page, not opened",
  hint: "the hint in an empty field",
  styled: "words added by the style sheet",
};

/** 2.96 is not 3: always round down, so a number never looks better than it is. @param {number} n */
export const down = (n) => (Math.floor(n * 10) / 10).toFixed(1);
/** @param {string} t @param {number} most */
export const short = (t, most) => { const c = [...t]; return c.length > most ? `${c.slice(0, most - 1).join("").trimEnd()}…` : t; };
/** @param {number} n @param {string} one */
export const count = (n, one) => `${n} ${one}${n === 1 ? "" : "s"}`;
/** @param {Verdict} v */
export const howLong = (v) => (v.hardAt.length === v.stops.length ? (v.stops.length === 1 ? "at its one stop" : "all the time it rests") : `${v.hardAt.length} of ${v.stops.length} stops`);

/** @param {Result} r */
export function sizeText(r) {
  const hard = worstFirst(r.verdicts), not = r.verdicts.filter((v) => v.verdict === "unmeasured"), measured = r.verdicts.length - not.length;
  const lines = [`${r.name[0].toUpperCase()}${r.name.slice(1)}, ${r.width} wide: ${count(measured, "text")} measured at ${count(r.stops, "stop")}`];
  if (hard.length) {
    lines.push("", "  Hard to read");
    for (const v of hard) lines.push(`    ${`"${short(v.text, 40)}"`.padEnd(43)} ${howLong(v).padEnd(22)} ${v.hardAt.length === 1 ? "" : "worst "}${down(v.ratio)}, needs ${v.need}`);
  } else if (measured) lines.push("", "  Nothing hard to read");
  if (r.accepted.length) {
    lines.push("", "  Accepted by you");
    for (const a of r.accepted) lines.push(`    "${short(a.text, 40)}": ${a.why}`);
  }
  if (not.length) {
    lines.push("", "  Not measured, look at these yourself");
    for (const v of not.slice(0, 8)) lines.push(`    ${`"${short(v.text, 40)}"`.padEnd(43)} ${WHY[/** @type {import("../judge/verdict.js").Why} */ (v.why)]}`);
    if (not.length > 8) lines.push(`    and ${not.length - 8} more, in the report`);
  }
  return lines.join("\n");
}

/** @param {string[]} gone */
export function lostText(gone) {
  if (!gone.length) return "With less motion: every text is still there";
  return ["With less motion: these texts never appear", ...gone.slice(0, 8).map((t) => `    "${short(t, 60)}"`), ...(gone.length > 8 ? [`    and ${gone.length - 8} more, in the report`] : [])].join("\n");
}

/**
 * Takes the known cases out. Each needs a reason, so the next person knows why.
 * @param {Verdict[]} verdicts @param {{ text: string, why: string }[]} known
 */
export function accept(verdicts, known) {
  const used = known.filter((k) => verdicts.some((v) => v.verdict === "hard" && v.text === k.text));
  return { verdicts: verdicts.filter((v) => !(v.verdict === "hard" && used.some((k) => k.text === v.text))), accepted: used };
}

/** @param {string} json @returns {{ text: string, why: string }[]} */
export function readKnown(json) {
  let file;
  try { file = JSON.parse(json); } catch (e) { throw new Error(`stillreads.json is not valid JSON: ${/** @type {Error} */ (e).message}`); }
  if (!Array.isArray(file?.accept)) throw new Error('stillreads.json needs a list called "accept".');
  for (const a of file.accept) if (typeof a?.text !== "string" || typeof a.why !== "string" || !a.why.trim())
    throw new Error(`stillreads.json: each accepted text needs "text" and a reason in "why". Look at ${JSON.stringify(a)}.`);
  return file.accept;
}

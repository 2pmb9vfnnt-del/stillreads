/** @typedef {"moving" | "fading" | "filled" | "mixed" | "other-colour" | "unsteady" | "frame" | "hint" | "styled"} Why */
/** One text at one stop. @typedef {{ id: string, text: string, alpha: number, state: "ok" | "covered" | Why, hard: boolean, ratio: number, need: number }} Sight */
/** @typedef {{ text: string, verdict: "hard" | "fine" | "unmeasured", why?: Why, stops: number[], hardAt: number[], ratio: number, need: number }} Verdict */

/** Two alphas this close are the same. */
const SAME = 0.02;

/**
 * One verdict for each text, over the whole page.
 * A text on its way in or out is not judged: only where it rests.
 * @param {Sight[][]} stops @returns {Verdict[]}
 */
export function verdicts(stops) {
  /** @type {Map<string, { text: string, at: Map<number, Sight> }>} */
  const texts = new Map();
  stops.forEach((sights, i) => sights.forEach((s) => {
    if (s.state === "covered") return;
    const t = texts.get(s.id) ?? { text: s.text, at: new Map() };
    t.at.set(i, s);
    texts.set(s.id, t);
  }));
  return [...texts.values()].map(({ text, at }) => {
    const most = Math.max(...[...at.values()].map((s) => s.alpha));
    /** @type {Map<Why, number>} */
    const whys = new Map();
    const judged = [...at].filter(([i, s]) => {
      const why = s.state !== "ok" && s.state !== "covered" ? s.state : resting(at, i, most) ? null : "fading";
      if (why) whys.set(why, (whys.get(why) ?? 0) + 1);
      return !why;
    });
    // Something always on the move can be in the same place twice by chance.
    const drifting = (whys.get("moving") ?? 0) > judged.length;
    if (!judged.length || drifting) return { text, verdict: "unmeasured", why: [...whys].sort((a, b) => b[1] - a[1])[0][0], stops: [], hardAt: [], ratio: 0, need: 0 };
    const hard = judged.filter(([, s]) => s.hard), of = hard.length ? hard : judged;
    const worst = of.reduce((a, b) => (b[1].ratio / b[1].need < a[1].ratio / a[1].need ? b : a))[1];
    return { text, verdict: hard.length ? "hard" : "fine", stops: judged.map(([i]) => i), hardAt: hard.map(([i]) => i), ratio: worst.ratio, need: worst.need };
  });
}

/** At rest: as solid as it ever gets, or equally faint at the stop before or after. @param {Map<number, Sight>} at @param {number} i @param {number} most */
function resting(at, i, most) {
  const a = /** @type {Sight} */ (at.get(i)).alpha;
  return a >= most - SAME || [i - 1, i + 1].some((j) => { const s = at.get(j); return s !== undefined && Math.abs(s.alpha - a) <= SAME; });
}

/** Worst first: the ones that are hard for the largest part of their time. @param {Verdict[]} all */
export const worstFirst = (all) => all.filter((v) => v.verdict === "hard")
  .sort((a, b) => b.hardAt.length / b.stops.length - a.hardAt.length / a.stops.length || a.ratio / a.need - b.ratio / b.need);

/** Texts people can see, but not when they ask for less movement. @param {Verdict[]} usual @param {string[]} seenStill */
export function lost(usual, seenStill) {
  const still = new Set(seenStill);
  return [...new Set(usual.map((v) => v.text))].filter((t) => !still.has(t));
}

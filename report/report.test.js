import assert from "node:assert/strict";
import { test } from "node:test";
import { page } from "./page.js";
import { accept, down, lostText, readKnown, short, sizeText } from "./words.js";

/** @param {Partial<import("../judge/verdict.js").Verdict>} o @returns {import("../judge/verdict.js").Verdict} */
const v = (o) => ({ text: "Play", verdict: "hard", stops: [0, 1, 2], hardAt: [1], ratio: 2.96, need: 3, ...o });
/** @param {import("../judge/verdict.js").Verdict[]} verdicts */
const side = (verdicts) => ({ name: "computer", width: 1280, stops: 3, screens: 4, verdicts, accepted: [], pictures: [0, 0.5, 1].map((share) => ({ share, picture: "AAAA", boxes: [{ text: "Play", hard: true, x: 1, y: 1, w: 9, h: 9 }] })) });

test("a number never looks better than it is", () => { assert.equal(down(2.96), "2.9"); assert.equal(down(4.499), "4.4"); });
test("short text, also with letters outside the basic set", () => { assert.equal(short("मुंबई लोकल", 5), "मुंब…"); assert.equal(short("Play", 4), "Play"); });
test("what it could not measure is said, not hidden", () => {
  const t = sizeText(side([v({ verdict: "unmeasured", why: "moving", stops: [], hardAt: [] })]));
  assert.match(t, /0 texts measured/); assert.match(t, /Not measured, look at these yourself/); assert.doesNotMatch(t, /Nothing hard/);
});
test("accepted cases need a reason, and only cover that text", () => {
  assert.throws(() => readKnown('{"accept":[{"text":"Play"}]}'), /reason/);
  assert.throws(() => readKnown("{"), /not valid JSON/);
  const r = accept([v({}), v({ text: "Stop" })], readKnown('{"accept":[{"text":"Play","why":"also in the menu"},{"text":"Gone","why":"old"}]}'));
  assert.deepEqual([r.verdicts.map((x) => x.text), r.accepted.map((a) => a.text)], [["Stop"], ["Play"]]);
});
test("words from the page cannot become code in the report", () => {
  const evil = `<img src=x onerror="alert(1)">'`;
  const html = page(`https://x.example/?<script>`, [side([v({ text: evil })])], [evil]);
  assert.ok(!html.includes("<img src=x") && !html.includes("?<script>"));
  assert.match(html, /default-src 'none'/);
});
test("only the stops where it is hard are marked", () => {
  assert.equal(page("u", [side([v({})])], []).match(/<rect /g)?.length, 1);
  assert.match(page("u", [side([v({ verdict: "fine", hardAt: [] })])], []), /Nothing is hard to read/);
});
test("a report on a local file does not give away the folders it was in", () => {
  const html = page("file:///C:/Users/someone/my%20page.html", [side([])], []);
  assert.ok(!html.includes("someone") && html.includes("my page.html"));
});
test("lost words", () => { assert.match(lostText(["Hello"]), /never appear\n {4}"Hello"/); });

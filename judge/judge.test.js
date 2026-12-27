import assert from "node:assert/strict";
import { test } from "node:test";
import { light, need, ratio } from "./contrast.js";
import { judge } from "./line.js";
import { lost, verdicts, worstFirst } from "./verdict.js";

const hex = (/** @type {string} */ h) => light(...(/** @type {[number, number, number]} */ ([0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)))));

test("contrast, worked out by hand from the W3C's definition", () => {
  assert.equal(ratio(hex("ffffff"), hex("000000")), 21);
  assert.equal(ratio(hex("777777"), hex("777777")), 1);
  // #808080: ((0.50196 + 0.055) / 1.055) ^ 2.4 = 0.21586, so 1.05 / 0.26586 = 3.949
  assert.ok(Math.abs(ratio(hex("808080"), hex("ffffff")) - 3.949) < 0.002);
  // pure red: light 0.2126, so 1.05 / 0.2626 = 3.998. Pure blue: 1.05 / 0.1222 = 8.592
  assert.ok(Math.abs(ratio(hex("ff0000"), hex("ffffff")) - 3.998) < 0.002);
  assert.ok(Math.abs(ratio(hex("0000ff"), hex("ffffff")) - 8.592) < 0.002);
  // the well-known pair on either side of the limit
  assert.ok(ratio(hex("767676"), hex("ffffff")) >= 4.5);
  assert.ok(ratio(hex("777777"), hex("ffffff")) < 4.5);
});
test("large words need less", () => {
  assert.deepEqual([need(16, false), need(24, false), need(19, true), need(19, false), need(18, true)], [4.5, 3, 3, 4.5, 4.5]);
});

/** A made-up picture: bars as letters. @param {(x: number) => number[]} back @param {number[] | null} letters */
function picture(back, letters) {
  const w = 120, h = 24, px = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px.set(letters && x % 8 < 3 && y > 4 && y < 19 ? letters : back(x), (y * w + x) * 3);
  return { w, h, n: 3, px };
}
const line = { x: 0, y: 4, right: 120, bottom: 20, size: 16, bold: false, colour: /** @type {[number, number, number]} */ ([255, 255, 255]), alpha: 1 };
const see = (/** @type {(x: number) => number[]} */ back, drawn = [255, 255, 255]) => judge(line, picture(back, drawn), picture(back, null), picture(back, [255, 0, 255]));

test("a line is judged by what is behind it", () => {
  assert.equal(see(() => [16, 32, 74]).hard, false);
  assert.equal(see(() => [230, 230, 230]).hard, true);
  assert.equal(see((x) => (x > 70 ? [230, 230, 230] : [16, 32, 74])).hard, true, "a window behind part of the line");
  assert.equal(see((x) => (x > 50 && x < 55 ? [255, 255, 255] : [16, 32, 74])).hard, false, "a thin pole");
});
test("letters in the same colour as the wall are hard, not missing", () => {
  const r = see(() => [255, 255, 255]);
  assert.deepEqual([r.state, r.hard, r.ratio], ["ok", true, 1]);
});
test("letters behind something, or in another colour than the page says", () => {
  const wall = () => [20, 20, 20];
  assert.equal(judge(line, picture(wall, null), picture(wall, null), picture(wall, null)).state, "covered");
  assert.equal(see(wall, [255, 0, 0]).state, "other-colour");
});

/** @param {number} alpha @param {boolean} hard @param {any} [state] */
const s = (alpha, hard, state = "ok") => [{ id: "a", text: "Words", alpha, state, hard, ratio: hard ? 2 : 8, need: 4.5 }];
test("fading words are judged only where they rest", () => {
  const [v] = verdicts([s(0.4, true), s(1, false), s(1, false), s(0.5, true)]);
  assert.deepEqual([v.verdict, v.stops], ["fine", [1, 2]]);
  assert.equal(verdicts([s(0.3, true), s(0.3, true), s(1, false)])[0].verdict, "hard", "faint for a while counts");
});
test("what cannot be judged is never fine", () => {
  const [v] = verdicts([s(1, false, "moving"), s(1, false, "moving")]);
  assert.deepEqual([v.verdict, v.why], ["unmeasured", "moving"]);
  assert.deepEqual(verdicts([s(1, true, "covered")]), []);
});
test("worst first, and lost words", () => {
  const all = verdicts([[...s(1, true), { ...s(1, true)[0], id: "b", text: "Always" }], [...s(1, false), { ...s(1, true)[0], id: "b", text: "Always" }]]);
  assert.deepEqual(worstFirst(all).map((v) => v.text), ["Always", "Words"]);
  assert.deepEqual(lost(all, ["Words"]), ["Always"]);
});
test("a text that nearly always moves is not judged by the one time it seemed still", () => {
  const [v] = verdicts([s(1, false, "moving"), s(1, true), s(1, false, "moving"), s(1, false, "moving")]);
  assert.deepEqual([v.verdict, v.why], ["unmeasured", "moving"]);
  assert.equal(verdicts([s(1, false, "moving"), s(1, true), s(1, true)])[0].verdict, "hard");
});

// Runs Stillreads on every page in pages/ and compares with the answers written there by a person.
// node tools/pages.js [name ...]
import { readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { lost, verdicts } from "../judge/verdict.js";
import { openChrome } from "../read/chrome.js";
import { readPage, SIZES } from "../read/read.js";

const folder = new URL("../pages/", import.meta.url), { about, ...answers } = JSON.parse(readFileSync(new URL("answers.json", folder), "utf8"));
const names = readdirSync(folder).filter((f) => f.endsWith(".html")).map((f) => f.slice(0, -5));
for (const n of names) if (!answers[n]) throw new Error(`${n}.html has no answer in answers.json`);
const pick = process.argv.slice(2);
const server = createServer((q, r) => {
  const name = /^\/([a-z-]+)$/.exec(q.url ?? "")?.[1];
  if (!name || !names.includes(name)) return void r.writeHead(404).end();
  r.setHeader("content-type", "text/html; charset=utf-8").end(readFileSync(new URL(`${name}.html`, folder)));
});
await new Promise((ok) => server.listen(0, "127.0.0.1", () => ok(null)));
const port = /** @type {import("node:net").AddressInfo} */ (server.address()).port;
const chrome = await openChrome(), t0 = Date.now();
/** @type {{ name: string, size: import("../read/read.js").Size }[]} */
const jobs = names.filter((n) => !pick.length || pick.includes(n)).flatMap((name) => [SIZES.computer, SIZES.phone].map((size) => ({ name, size })));
const all = jobs.length;
let wrong = 0;

/** @param {typeof jobs[number]} job */
async function check({ name, size }) {
  const url = `http://127.0.0.1:${port}/${name}`, want = { ...answers[name], ...(size.phone ? answers[name].phone ?? {} : {}) };
  if (size.phone && answers[name].phone) for (const k of ["hard", "fine"]) want[k] = answers[name].phone[k];
  const tab = await chrome.tab(), errors = [];
  const { sights } = await readPage(tab, url, size);
  await tab.close();
  const got = verdicts(sights), by = (/** @type {string} */ v) => got.filter((g) => g.verdict === v).map((g) => g.text).sort();
  for (const v of ["hard", "fine", "unmeasured"]) {
    const a = JSON.stringify(by(v)), b = JSON.stringify([...(want[v] ?? [])].sort());
    if (a !== b) errors.push(`${v}: got ${a}, should be ${b}`);
  }
  if (want.ratio && !errors.length) { const r = got.find((g) => g.verdict === "hard")?.ratio ?? 0; if (Math.abs(r - want.ratio) > 0.05) errors.push(`contrast ${r.toFixed(2)}, should be ${want.ratio}`); }
  if (want.sometimes) for (const g of got) if (g.hardAt.length === g.stops.length) errors.push(`hard all the time, should be only at some stops`);
  if (want.lost) {
    const quiet = await chrome.tab(), calm = await readPage(quiet, url, size, { still: true });
    await quiet.close();
    const gone = lost(got, verdicts(calm.sights).map((v) => v.text));
    if (JSON.stringify(gone) !== JSON.stringify(want.lost)) errors.push(`lost with less motion: ${JSON.stringify(gone)}, should be ${JSON.stringify(want.lost)}`);
  }
  if (errors.length) { wrong++; console.log(`✗ ${name} (${size.name})\n    ${errors.join("\n    ")}`); }
}
try {
  await Promise.all(Array.from({ length: 10 }, async () => { for (let j; (j = jobs.shift());) await check(j).catch((e) => { wrong++; console.log(`✗ ${j?.name} (${j?.size.name})\n    ${e.stack}`); }); }));
} finally { await chrome.close(); server.close(); }
console.log(`${all - wrong} of ${all} right, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
process.exitCode = wrong ? 1 : 0;

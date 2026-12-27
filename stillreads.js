#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { lost, verdicts } from "./judge/verdict.js";
import { openChrome, Problem } from "./read/chrome.js";
import { readPage, readStill, SIZES } from "./read/read.js";
import { page } from "./report/page.js";
import { accept, lostText, readKnown, sizeText } from "./report/words.js";

const HELP = `stillreads <address or .html file>

Scrolls through your page in Chrome, at computer and phone size, and shows where
the words are hard to read against the picture behind them.

  --stops <n>       how many places to stop at (2 to 200, normally two a screen)
  --wait <seconds>  extra time before starting, for a page with an intro
  --report <file>   where to write the pictures (stillreads-report.html)
  --no-report       only the answer here
  --help

Ends with 0 if nothing is hard to read, 1 if something is, 2 if it could not check.
Known cases go in stillreads.json: { "accept": [{ "text": "Play", "why": "..." }] }

It opens and scrolls your page, nothing else. Use it on pages you own or may test.`;

/** @returns {Promise<number>} the exit code */
async function main() {
  let args;
  try {
    args = parseArgs({ allowPositionals: true, options: { stops: { type: "string" }, wait: { type: "string" }, report: { type: "string" }, "no-report": { type: "boolean" }, help: { type: "boolean", short: "h" } } });
  } catch (e) { throw new Problem(`${/** @type {Error} */ (e).message}\n\n${HELP}`); }
  const { values, positionals } = args;
  if (values.help) { console.log(HELP); return 0; }
  if (positionals.length !== 1) throw new Problem(HELP);
  const stops = number(values.stops, "--stops", 2, 200), wait = number(values.wait, "--wait", 0, 120);
  const url = address(positionals[0]);
  let known;
  try { known = existsSync("stillreads.json") ? readKnown(readFileSync("stillreads.json", "utf8")) : []; } catch (e) { throw new Problem(/** @type {Error} */ (e).message); }

  const chrome = await openChrome(), quit = () => { chrome.close().finally(() => process.exit(130)); };
  process.once("SIGINT", quit);
  try {
    const at = [0, 0, 0], of = [0, 0, 0], show = process.stderr.isTTY;
    const options = (/** @type {number} */ i) => ({ stops, wait, onStop(/** @type {number} */ done, /** @type {number} */ all) {
      at[i] = done; of[i] = all;
      if (show) process.stderr.write(`\r  ${at.reduce((a, b) => a + b)} of ${of.every(Boolean) ? of.reduce((a, b) => a + b) : "?"} stops `);
    } });
    const [seenStill, ...readings] = await Promise.all([
      chrome.tab().then((t) => readStill(t, url, SIZES.computer, options(2))),
      chrome.tab().then((t) => readPage(t, url, SIZES.computer, options(0))),
      chrome.tab().then((t) => readPage(t, url, SIZES.phone, options(1))),
    ]);
    if (show) process.stderr.write("\r                              \r");
    const all = readings.map((r) => verdicts(r.sights));
    if (!all[0].length && !all[1].length) throw new Problem("Found no text on this page. Words drawn inside a picture or canvas cannot be measured.");
    const results = readings.map((r, i) => ({ name: r.size.name, width: r.size.width, stops: r.stops.length, screens: r.screens, ...accept(all[i], known) }));
    const gone = lost(all[0], seenStill);
    console.log(`\n${url}\n\n${results.map(sizeText).join("\n\n")}\n\n${lostText(gone)}`);
    if (readings[0].screens < 0.01) console.log("\nThis page does not scroll in the usual way, so only its first view was checked.");
    if (!values["no-report"]) {
      const file = resolve(values.report ?? "stillreads-report.html");
      writeFileSync(file, page(url, results.map((r, i) => ({ ...r, pictures: readings[i].stops })), gone));
      console.log(`\nPictures: ${file}\nThey show your page as it was, so look before you share them.`);
    }
    return results.some((r) => r.verdicts.some((v) => v.verdict === "hard")) || gone.length ? 1 : 0;
  } finally { process.off("SIGINT", quit); await chrome.close(); }
}

/** @param {string | undefined} v @param {string} name @param {number} least @param {number} most */
function number(v, name, least, most) {
  if (v === undefined) return undefined;
  const n = Number(v);
  if (!v.trim() || !(n >= least && n <= most) || (name === "--stops" && !Number.isInteger(n))) throw new Problem(`${name} needs a ${name === "--stops" ? "whole " : ""}number from ${least} to ${most}.`);
  return n;
}

/** @param {string} given */
function address(given) {
  if (/^https?:\/\//i.test(given)) { if (!URL.canParse(given)) throw new Problem(`"${given}" is not a web address.`); return new URL(given).href; }
  if (existsSync(given)) return pathToFileURL(resolve(given)).href;
  if (/^(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(given)) return `http://${given}`;
  if (/^[\w-]+(\.[\w-]+)+(:\d+)?(\/|$)/.test(given) && !/\.html?$/i.test(given)) return `https://${given}`;
  throw new Problem(`"${given}" is neither a web address nor a file here.`);
}

try { process.exitCode = await main(); } catch (e) {
  console.error(e instanceof Problem ? e.message : e);
  process.exitCode = 2;
}

// The command as a person runs it, with a real Chrome.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

const program = fileURLToPath(new URL("../stillreads.js", import.meta.url)), pages = fileURLToPath(new URL("../pages/", import.meta.url));
const place = mkdtempSync(join(tmpdir(), "stillreads test "));
after(() => rmSync(place, { recursive: true, force: true }));
/** @param {string} dir @param {string[]} args @returns {Promise<{ code: number, out: string, err: string }>} */
const run = (dir, ...args) => new Promise((ok) => {
  const cwd = join(place, dir);
  mkdirSync(cwd, { recursive: true });
  execFile(process.execPath, [program, ...args], { cwd }, (e, out, err) => ok({ code: e ? Number(e.code) : 0, out, err }));
});
const options = { concurrency: 4 };

test("the command", options, async (t) => {
  await Promise.all([
    t.test("a clean page ends with 0 and writes the report", async () => {
      const r = await run("clean", join(pages, "plain-good.html"));
      assert.equal(r.code, 0, r.out + r.err);
      assert.match(r.out, /Nothing hard to read[^]*every text is still there/);
      assert.match(readFileSync(join(place, "clean", "stillreads-report.html"), "utf8"), /Nothing is hard to read/);
    }),
    t.test("a hard page ends with 1, and leaves no file when asked", async () => {
      const r = await run("hard", join(pages, "plain-bad.html"), "--no-report");
      assert.equal(r.code, 1);
      assert.match(r.out, /"Pale grey words on white" +all the time it rests +worst 2\.3, needs 4\.5/);
      assert.ok(!existsSync(join(place, "hard", "stillreads-report.html")));
    }),
    t.test("an accepted case ends with 0 and shows the reason", async () => {
      mkdirSync(join(place, "known"), { recursive: true });
      writeFileSync(join(place, "known", "stillreads.json"), '{"accept":[{"text":"Pale grey words on white","why":"a test page"}]}');
      const r = await run("known", join(pages, "plain-bad.html"), "--no-report");
      assert.equal(r.code, 0, r.out + r.err);
      assert.match(r.out, /Accepted by you\n +"Pale grey words on white": a test page/);
    }),
    t.test("words lost with less motion end with 1", async () => {
      const r = await run("motion", join(pages, "motion-only.html"), "--no-report");
      assert.equal(r.code, 1);
      assert.match(r.out, /never appear\n +"Words only motion brings in"/);
    }),
    t.test("a page without text is not called fine", async () => {
      writeFileSync(join(place, "empty page.html"), "<!doctype html><title>x</title><canvas></canvas>");
      const r = await run("empty", join(place, "empty page.html"));
      assert.deepEqual([r.code, /Found no text/.test(r.err)], [2, true]);
    }),
    t.test("an error page is not checked as if it were the page", async () => {
      const server = createServer((_, a) => a.writeHead(404, { "content-type": "text/html" }).end("<p>Not here</p>"));
      await new Promise((ok) => server.listen(0, "127.0.0.1", () => ok(null)));
      const r = await run("gone", `http://127.0.0.1:${/** @type {any} */ (server.address()).port}/`);
      server.close();
      assert.deepEqual([r.code, /error 404/.test(r.err)], [2, true], r.err);
    }),
    t.test("a site that is not there", async () => {
      const r = await run("none", "http://127.0.0.1:9/");
      assert.deepEqual([r.code, /Could not open/.test(r.err)], [2, true], r.err);
    }),
    t.test("wrong ways to call it say what is wrong, without starting Chrome", async () => {
      for (const [args, say] of /** @type {[string[], RegExp][]} */ ([[[], /stillreads <address/], [["nope.html"], /neither a web address nor a file/], [["https://x.example", "--stops", "1"], /whole number from 2 to 200/], [["https://x.example", "--wait", "soon"], /number from 0/], [["https://x.example", "--fast"], /--fast/]])) {
        const r = await run("wrong", ...args);
        assert.equal(r.code, 2); assert.match(r.err, say);
      }
      writeFileSync(join(place, "wrong", "stillreads.json"), '{"accept":[{"text":"Play"}]}');
      assert.match((await run("wrong", "https://x.example")).err, /reason in "why"/);
    }),
  ]);
});

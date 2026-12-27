// Makes 20 cut-outs from a page for a person to mark "easy" or "hard", without showing what the tool thinks.
// node tools/eyes.js <address>            writes out/eyes.html and, apart from it, out/eyes-key.json
// node tools/eyes.js --check "1E 2H ..."  compares a person's marks with the key
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { openChrome } from "../read/chrome.js";
import { readPage, SIZES } from "../read/read.js";

const [first, second] = process.argv.slice(2);
if (first === "--check") check(second); else if (first) await make(first); else throw new Error("give an address");

/** @param {string} url */
async function make(url) {
  const chrome = await openChrome();
  const readings = await Promise.all([SIZES.computer, SIZES.phone].map(async (s) => readPage(await chrome.tab(), url, s, { quality: 95 }))).finally(() => chrome.close());
  /** @typedef {{ text: string, hard: boolean, share: number, ratio: number, need: number, at: number, size: import("../read/read.js").Size, picture: string, box: number[] }} One */
  /** @type {One[]} */
  const all = [];
  for (const r of readings) r.sights.forEach((sights, at) => { for (const s of sights) {
    const boxes = r.stops[at].boxes.filter((b) => b.text === s.text);
    if (s.state !== "ok" || !boxes.length || s.alpha < 0.75) continue;
    const x = Math.min(...boxes.map((b) => b.x)), y = Math.min(...boxes.map((b) => b.y));
    all.push({ text: s.text, hard: s.hard, share: s.ratio / s.need, ratio: s.ratio, need: s.need, at, size: r.size, picture: r.stops[at].picture,
      box: [x, y, Math.max(...boxes.map((b) => b.x + b.w)) - x, Math.max(...boxes.map((b) => b.y + b.h)) - y] });
  } });
  // Five from each band, so both the clear and the doubtful cases are there.
  let seed = 7;
  const dice = () => (seed = (seed * 48271) % 2147483647) / 2147483647, mix = (/** @type {One[]} */ a) => a.map((v) => ({ v, d: dice() })).sort((p, q) => p.d - q.d).map((p) => p.v);
  /** @type {One[]} */
  const chosen = [];
  for (const [low, high] of [[0, 0.6], [0.6, 1], [1, 1.6], [1.6, 9]]) {
    let n = 0;
    for (const most of [1, 2, 3]) for (const o of mix(all.filter((a) => a.share >= low && a.share < high)))
      if (n < 5 && !chosen.includes(o) && chosen.filter((c) => c.text === o.text).length < most) { chosen.push(o); n++; }
  }
  const order = mix(chosen);
  mkdirSync("out", { recursive: true });
  writeFileSync("out/eyes-key.json", JSON.stringify(order.map((o, i) => ({ n: i + 1, text: o.text, tool: o.hard ? "H" : "E", ratio: +o.ratio.toFixed(2), need: o.need, size: o.size.name, stop: o.at })), null, 1));
  const cut = (/** @type {One} */ o, /** @type {number} */ i) => {
    const [x, y, w, h] = o.box, W = Math.min(o.size.width, Math.max(w + 160, 520)), H = Math.max(h + 140, 260);
    const l = Math.max(0, Math.min(o.size.width - W, x + w / 2 - W / 2)), t = Math.max(0, Math.min(o.size.height - H, y + h / 2 - H / 2));
    return `<section hidden data-n="${i + 1}"><div class="cut" style="width:${W}px;height:${H}px"><img alt="" src="data:image/jpeg;base64,${o.picture}" style="left:${-l}px;top:${-t}px;width:${o.size.width}px"><i style="left:${x - l - 14}px;top:${y - t - 10}px;width:${w + 28}px;height:${h + 20}px"></i></div></section>`;
  };
  writeFileSync("out/eyes.html", `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Easy or hard to read?</title>
<style>body{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;gap:24px;font:18px/1.5 system-ui,sans-serif;background:#f3f1ea;color:#1c2430;padding:24px;box-sizing:border-box}[hidden]{display:none!important}
h1{font-size:26px;margin:0;text-align:center;text-wrap:balance}p{margin:0;color:#56606c;text-align:center}.cut{position:relative;overflow:hidden;max-width:calc(100vw - 32px)}.cut img{position:absolute;max-width:none}
.cut i{position:absolute;--c:#fff;background:linear-gradient(var(--c),var(--c)) 0 0/14px 3px,linear-gradient(var(--c),var(--c)) 0 0/3px 14px,linear-gradient(var(--c),var(--c)) 100% 100%/14px 3px,linear-gradient(var(--c),var(--c)) 100% 100%/3px 14px;background-repeat:no-repeat;filter:drop-shadow(0 0 1px #000)}
.go{display:flex;gap:16px}button{font:inherit;font-weight:650;padding:14px 34px;border:2px solid #1c2430;border-radius:8px;background:none;color:inherit;cursor:pointer}button:hover{background:#1c2430;color:#fff}:focus-visible{outline:3px solid #1f5fa8;outline-offset:3px}#back{border-color:transparent;font-weight:400}
output{font:600 20px/1.6 ui-monospace,Consolas,monospace;max-width:60ch;text-align:center;user-select:all}</style>
<h1 id="ask">Can you read the words between the corner marks without effort?</h1><p id="where"></p>${order.map(cut).join("")}
<div class="go"><button data-m="E">Easy</button><button data-m="H">Hard</button><button id="back">Back</button></div><output hidden></output>
<script>const S=[...document.querySelectorAll("section")],m=[],q=s=>document.querySelector(s);function show(){const n=m.length,end=n===S.length;S.forEach((s,i)=>s.hidden=i!==n);q(".go").hidden=end;q("output").hidden=!end;
if(end){q("#ask").textContent="Thank you. Send me this line:";q("#where").textContent="";q("output").textContent=m.map((v,i)=>i+1+v).join(" ")}else q("#where").textContent=n+1+" of "+S.length+". Go with your first feeling. Keys: E for easy, H for hard."}
const mark=v=>{if(m.length<S.length){m.push(v);show()}};document.querySelectorAll("[data-m]").forEach(b=>b.onclick=()=>mark(b.dataset.m));q("#back").onclick=()=>{m.pop();show()};addEventListener("keydown",e=>{const k=e.key.toUpperCase();if((k==="E"||k==="H")&&!e.ctrlKey&&!e.metaKey)mark(k)});show()</script></html>`);
  console.log(`${order.length} pictures: out/eyes.html`);
}

/** @param {string} marks */
function check(marks) {
  const key = JSON.parse(readFileSync("out/eyes-key.json", "utf8")), said = new Map([...marks.matchAll(/(\d+)\s*([EH])/gi)].map((m) => [+m[1], m[2].toUpperCase()]));
  let same = 0;
  for (const k of key) { const p = said.get(k.n); if (!p) throw new Error(`no mark for ${k.n}`); if (p === k.tool) same++; else console.log(`${k.n}. person ${p}, tool ${k.tool}, contrast ${k.ratio} of ${k.need}, ${k.size}: ${k.text.slice(0, 50)}`); }
  console.log(`agree on ${same} of ${key.length}`);
}

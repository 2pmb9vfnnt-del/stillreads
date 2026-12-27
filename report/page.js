import { worstFirst } from "../judge/verdict.js";
import { count, down, howLong, WHY } from "./words.js";

/** @typedef {import("./words.js").Result & { pictures: import("../read/read.js").Stop[] }} Side */

/** @param {unknown} s */
const safe = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** One file, nothing fetched from anywhere. @param {string} url @param {Side[]} sides @param {string[]} gone */
export function page(url, sides, gone) {
  // A path on your computer often has your name in it, and reports get shared.
  if (url.startsWith("file:")) url = decodeURIComponent(new URL(url).pathname.split("/").pop() ?? "");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>Stillreads report</title><style>${CSS}</style></head><body>
<header><h1>${safe(title(sides))}</h1><p>${safe(url)}</p>
<div class="sizes">${sides.map((s, i) => `<button data-side="${i}" aria-pressed="${i === 0}">${safe(s.name)} <b>${count(worstFirst(s.verdicts).length, "problem")}</b></button>`).join("")}</div></header>
${sides.map(side).join("\n")}
${gone.length ? `<section class="notes"><h2>Missing with less motion</h2><p>People who ask their computer for less movement never see these.</p><ul>${gone.map((t) => `<li>${safe(t)}</li>`).join("")}</ul></section>` : ""}
<footer>Hard to read means less contrast than the W3C's guideline asks for: 4.5 to 1, or 3 to 1 for large words. Contrast is one part of being readable, and this is not proof that a page is accessible. The pictures show your page as it was, so look before you share this file.</footer>
<script>${JS}</script></body></html>
`;
}

/** One frame around all rows of a text. @param {import("../read/read.js").Stop["boxes"]} all @param {import("../read/read.js").Stop["boxes"][number]} b */
function together(all, b) {
  const a = all.find((q) => q.text === b.text);
  if (!a) return [...all, { ...b }];
  const right = Math.max(a.x + a.w, b.x + b.w), bottom = Math.max(a.y + a.h, b.y + b.h);
  a.x = Math.min(a.x, b.x); a.y = Math.min(a.y, b.y); a.w = right - a.x; a.h = bottom - a.y;
  return all;
}

/** @param {Side[]} sides */
function title(sides) {
  const n = new Set(sides.flatMap((s) => worstFirst(s.verdicts).map((v) => v.text))).size;
  return n ? `${count(n, "text")} ${n === 1 ? "is" : "are"} hard to read` : "Nothing is hard to read";
}

/** @param {Side} s @param {number} i */
function side(s, i) {
  const hard = worstFirst(s.verdicts), not = s.verdicts.filter((v) => v.verdict === "unmeasured"), known = new Set(s.accepted.map((a) => a.text));
  const bad = s.pictures.map((_, k) => hard.filter((v) => v.hardAt.includes(k)).length);
  const first = Math.max(0, hard.length ? hard[0].hardAt[0] : 0);
  return `<main data-name="${safe(s.name)}" data-first="${first}"${i ? " hidden" : ""}>
<nav aria-label="Stops down the page"><span class="end">Top</span><ol>${s.pictures.map((p, k) => `<li><button data-stop="${k}"${bad[k] ? ' class="bad"' : ""} aria-label="${Math.round(p.share * 100)}% down, ${bad[k] ? count(bad[k], "text") + " hard to read" : "fine"}"></button></li>`).join("")}</ol><span class="end">End</span></nav>
<div class="look"><figure>${s.pictures.map((p, k) => `<div class="stop" data-stop="${k}" hidden><img alt="The page ${Math.round(p.share * 100)}% of the way down" width="${s.width}" src="data:image/jpeg;base64,${p.picture}"><svg viewBox="0 0 ${s.width} ${s.name === "phone" ? 844 : 800}" aria-hidden="true">${p.boxes.filter((b) => b.hard && !known.has(b.text) && hard.some((v) => v.text === b.text && v.hardAt.includes(k))).reduce(together, []).map((b) => `<rect data-text="${safe(b.text)}" x="${b.x - 6}" y="${b.y - 4}" width="${b.w + 12}" height="${b.h + 8}"/>`).join("")}</svg></div>`).join("")}<figcaption></figcaption></figure>
<div class="list">${hard.length ? `<h2>Hard to read</h2><ul class="hard">${hard.map((v) => `<li><button data-stop="${v.hardAt[0]}" data-text="${safe(v.text)}"><q>${safe(v.text)}</q><span>${safe(howLong(v))}. ${v.hardAt.length > 1 ? "Worst c" : "C"}ontrast ${down(v.ratio)}, needs ${v.need}</span></button></li>`).join("")}</ul>` : "<h2>Nothing hard to read</h2>"}
${s.accepted.length ? `<h2>Accepted by you</h2><ul>${s.accepted.map((a) => `<li><q>${safe(a.text)}</q><span>${safe(a.why)}</span></li>`).join("")}</ul>` : ""}
${not.length ? `<h2>Not measured</h2><p>Look at these yourself.</p><ul>${not.map((v) => `<li><q>${safe(v.text)}</q><span>${safe(WHY[/** @type {import("../judge/verdict.js").Why} */ (v.why)])}</span></li>`).join("")}</ul>` : ""}</div></div></main>`;
}

const CSS = `
:root{--ground:#f3f1ea;--ink:#1c2430;--soft:#56606c;--line:#1f5fa8;--bad:#c22f1b;--rule:#cfcabc}
*{box-sizing:border-box}[hidden]{display:none!important}
body{margin:0;background:var(--ground);color:var(--ink);font:16px/1.5 system-ui,"Segoe UI",sans-serif;padding:32px clamp(16px,4vw,56px)}
button{font:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer;text-align:left}
:focus-visible{outline:3px solid var(--line);outline-offset:3px;border-radius:3px}
header{display:grid;grid-template-columns:1fr auto;gap:4px 32px;align-items:end}
h1{font-size:clamp(28px,4vw,44px);line-height:1.1;margin:0;letter-spacing:-.02em;text-wrap:balance}
header p{grid-row:2;margin:0;color:var(--soft);overflow-wrap:anywhere}
.sizes{grid-row:1/3;grid-column:2;display:flex;gap:24px}
.sizes button{padding:10px 0;border-bottom:3px solid transparent;color:var(--soft);text-transform:capitalize}.sizes b{display:block;font-weight:400;font-size:14px;text-transform:none}
.sizes [aria-pressed=true]{border-color:var(--line);color:var(--ink);font-weight:650}
nav{display:flex;align-items:center;gap:14px;margin:36px 0 28px;color:var(--soft);font-size:14px}
ol{list-style:none;display:flex;flex:1;margin:0;padding:0;position:relative;min-width:0}
ol::before{content:"";position:absolute;left:0;right:0;top:50%;height:6px;margin-top:-3px;background:var(--line);border-radius:3px}
ol li{flex:1;display:grid;place-items:center;min-width:0}
ol button{position:relative;width:100%;height:44px}
ol button::before{content:"";position:absolute;left:50%;top:50%;width:min(12px,90%);aspect-ratio:1;translate:-50% -50%;border-radius:50%;background:var(--ground);border:3px solid var(--line)}
ol .bad::before{width:min(20px,150%);background:var(--bad);border-color:var(--bad)}
ol [aria-current]::after{content:"";position:absolute;left:50%;top:-4px;translate:-50% 0;border:7px solid transparent;border-top:9px solid var(--ink)}
.look{display:grid;grid-template-columns:minmax(0,1.9fr) minmax(260px,1fr);gap:40px;align-items:start}
figure{margin:0;position:sticky;top:16px}
[data-name=phone] figure{justify-self:center;max-width:min(390px,100%,max(240px,calc((100vh - 60px)*390/844)))}
.stop{position:relative}img{display:block;width:100%;height:auto}svg{position:absolute;inset:0;width:100%;height:100%}
rect{fill:none;stroke:var(--bad);stroke-width:3;paint-order:stroke;outline:2px solid #fff}
rect.on{stroke-width:5}
figcaption{color:var(--soft);font-size:14px;margin-top:8px}
h2{font-size:18px;margin:0 0 8px}.list ul+h2{margin-top:32px}.list p{margin:0 0 8px;color:var(--soft)}
ul{list-style:none;margin:0;padding:0}.list li{border-top:1px solid var(--rule);padding:12px 0}
q{quotes:none;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.list span{display:block;color:var(--soft);font-size:14px}.hard q{font-weight:650}.hard span{color:var(--bad)}.hard button{width:100%}
.hard button:hover q{text-decoration:underline}
.notes{margin-top:40px;max-width:70ch}footer{margin-top:48px;color:var(--soft);font-size:14px;max-width:75ch}
@media(max-width:800px){header{display:block}.sizes{margin-top:16px}.look{grid-template-columns:1fr;gap:24px}figure{position:static}}`;

const JS = `
const $=(s,e=document)=>[...e.querySelectorAll(s)];
function go(m,k,text){for(const d of $(".stop",m))d.hidden=+d.dataset.stop!==k;
for(const b of $("nav button",m))+b.dataset.stop===k?b.setAttribute("aria-current","true"):b.removeAttribute("aria-current");
for(const r of $("rect",m))r.classList.toggle("on",r.dataset.text===text);
const b=$("nav button",m)[k];$("figcaption",m)[0].textContent=b.getAttribute("aria-label")+(matchMedia("(hover:hover)").matches?". Use the arrow keys to move.":"")}
for(const m of $("main")){let at=+m.dataset.first;go(m,at);
m.addEventListener("click",e=>{const b=e.target.closest("button[data-stop]");if(b){at=+b.dataset.stop;go(m,at,b.dataset.text)}});
addEventListener("keydown",e=>{if(m.hidden)return;const d={ArrowLeft:-1,ArrowRight:1}[e.key];if(!d)return;const n=$("nav button",m);at=Math.max(0,Math.min(n.length-1,at+d));go(m,at);if(document.activeElement.closest("nav"))n[at].focus()})}
for(const b of $(".sizes button"))b.addEventListener("click",()=>{for(const c of $(".sizes button"))c.setAttribute("aria-pressed",c===b);$("main").forEach((m,i)=>m.hidden=i!==+b.dataset.side)});`;

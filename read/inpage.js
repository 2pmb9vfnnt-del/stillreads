// Everything here runs inside the page being checked. It is sent there as text, so each function stands alone.

/** @typedef {{ x: number, y: number, right: number, bottom: number, size: number, bold: boolean, colour: [number, number, number], alpha: number, onTop: boolean }} Row */
/** @typedef {{ id: string, text: string, how: "plain" | "filled" | "mixed" | "frame" | "hint" | "styled", rows: Row[] }} Found */

/** Runs before the page's own code: lets us hold the page still while the pictures are taken. */
export function before() {
  const w = /** @type {any} */ (window);
  const raf = w.requestAnimationFrame.bind(w), stop = w.cancelAnimationFrame.bind(w), later = w.setTimeout.bind(w);
  let held = false, next = 1;
  /** @type {(() => void)[]} */
  const queue = [];
  const frames = new Map();
  w.requestAnimationFrame = (/** @type {FrameRequestCallback} */ does) => {
    const id = next++;
    const ask = () => { if (frames.has(id)) frames.set(id, raf((/** @type {number} */ t) => { if (held) return queue.push(ask); frames.delete(id); does(t); })); };
    frames.set(id, 0);
    if (held) queue.push(ask); else ask();
    return id;
  };
  w.cancelAnimationFrame = (/** @type {number} */ id) => { stop(frames.get(id) ?? 0); frames.delete(id); };
  for (const name of ["setTimeout", "setInterval"]) {
    const real = w[name].bind(w);
    w[name] = (/** @type {any} */ does, /** @type {any[]} */ ...rest) => real(typeof does !== "function" ? does : (/** @type {any[]} */ ...args) => {
      if (!held) return does(...args);
      if (name === "setTimeout") queue.push(() => does(...args));
    }, ...rest);
  }
  /** @type {HTMLMediaElement[]} */
  let films = [];
  Object.defineProperty(w, "__stillreads", { value: {
    raf, later, ids: new WeakMap(), lastId: 0, names: new Map(), sheets: {},
    /** @param {boolean} on */
    hold(on) {
      held = on;
      if (on) { films = [...document.querySelectorAll("video")].filter((v) => !v.paused); films.forEach((v) => v.pause()); }
      else { films.forEach((v) => v.play().catch(() => {})); for (const does of queue.splice(0)) does(); }
    },
  } });
}

/** All places styles can live: the page and its open components. */
function roots() {
  /** @type {(Document | ShadowRoot)[]} */
  const all = [document];
  for (let i = 0; i < all.length; i++) for (const e of all[i].querySelectorAll("*")) if (e.shadowRoot) all.push(e.shadowRoot);
  return all;
}

/** Paints the letters: "plain" as they are, "none" gone, "loud" all in one colour, "back" undoes everything. @param {"plain" | "none" | "loud" | "back"} how */
export function paint(how) {
  const w = /** @type {any} */ (window).__stillreads;
  // Three extra :not()s so this wins over the page's own !important rules.
  const every = ":not(#_):not(#_):not(#_)", colour = how === "loud" ? "rgb(255,0,255)" : "transparent";
  const sheet = (/** @type {string} */ css) => { const s = new CSSStyleSheet(); s.replaceSync(css); return s; };
  w.sheets.calm ??= sheet(`*${every},*${every}::before,*${every}::after{transition:none!important;caret-color:transparent!important}`);
  const mine = [w.sheets.calm, w.sheets.letters];
  w.sheets.letters = how === "none" || how === "loud"
    ? sheet(`*${every},*${every}::before,*${every}::after{color:${colour}!important;-webkit-text-fill-color:${colour}!important}text${every},text${every} *{fill:${colour}!important}`) : undefined;
  for (const calm of [true, false]) {
    if (!calm && how !== "back") break;
    for (const root of roots()) {
      root.adoptedStyleSheets = [...root.adoptedStyleSheets.filter((s) => !mine.includes(s)), ...(calm ? [w.sheets.calm] : []), ...(w.sheets.letters ? [w.sheets.letters] : [])];
      void (root === document ? document.documentElement : /** @type {ShadowRoot} */ (root).host).getBoundingClientRect();
    }
    void document.documentElement.offsetHeight;
  }
  return new Promise((ok) => w.raf(() => w.raf(ok)));
}

/** The words on the screen now, by block of text, with each row of letters. @returns {Found[]} */
export function words() {
  const w = /** @type {any} */ (window).__stillreads, W = innerWidth, H = innerHeight;
  /** @type {Text[]} */
  const nodes = [];
  const walk = (/** @type {Node} */ n) => {
    if (n.nodeType === 3) { nodes.push(/** @type {Text} */ (n)); return; }
    if (n instanceof Element) {
      if (/^(script|style|noscript|template|title|desc|select|textarea|iframe)$/i.test(n.tagName)) return;
      if (n.shadowRoot) return n.shadowRoot.childNodes.forEach(walk);
      if (n instanceof HTMLSlotElement && n.assignedNodes().length) return n.assignedNodes().forEach(walk);
    }
    n.childNodes.forEach(walk);
  };
  walk(document.body);
  /** @param {Element} e @returns {Element | null} */
  const up = (e) => e.assignedSlot ?? e.parentElement ?? (e.getRootNode() instanceof ShadowRoot ? /** @type {ShadowRoot} */ (e.getRootNode()).host : null);
  /** The block these letters belong to: a heading cut into words is still one heading. @param {Element} e */
  const block = (e) => {
    const svg = e.closest("text");
    if (svg) return svg;
    for (let k = e; ; ) {
      const d = getComputedStyle(k).display, p = up(k);
      if (!p || !/^(inline|contents)/.test(d) || (d !== "inline" && k.matches("a,button,label,summary,[role=button]"))) return k;
      k = p;
    }
  };
  /** @type {Map<Element, Text[]>} */
  const blocks = new Map();
  for (const n of nodes) {
    const e = /** @type {Element} */ (n.parentElement ?? /** @type {ShadowRoot} */ (n.getRootNode()).host);
    if (!e.checkVisibility({ visibilityProperty: true })) continue;
    const b = block(e);
    blocks.set(b, [...(blocks.get(b) ?? []), n]);
  }
  /** @type {Found[]} */
  const found = [];
  const range = document.createRange();
  const tint = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  /** Any CSS colour as numbers. @param {string} css @returns {number[]} */
  const rgb = (css) => {
    const m = /^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/.exec(css);
    if (m) return [+m[1], +m[2], +m[3], +(m[4] ?? 1)];
    if (!tint) return [0, 0, 0, 0];
    tint.canvas.width = tint.canvas.height = 1;
    tint.fillStyle = css;
    tint.fillRect(0, 0, 1, 1);
    const d = tint.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2], d[3] / 255];
  };
  /** The text of a block. Words in boxes of their own often have only a gap between them, no space. @param {Element} b @param {Text[]} texts */
  const name = (b, texts) => {
    const raw = b.localName === "text" ? b.textContent ?? "" : texts.map((n) => n.data).join("\0");
    if (!w.names.has(raw)) {
      let all = "", end = 0;
      for (const n of b.localName === "text" ? [] : texts) {
        range.selectNodeContents(n);
        const q = [...range.getClientRects()], size = parseFloat(getComputedStyle(/** @type {Element} */ (n.parentElement ?? b)).fontSize);
        if (all && q.length && n.data.trim() && (q[0].left - end > size * 0.15 || q[0].left < end - size)) all += " ";
        all += n.data;
        if (q.length && n.data.trim()) end = q[q.length - 1].right;
      }
      w.names.set(raw, (all || raw).replace(/\s+/g, " ").trim());
    }
    return w.names.get(raw);
  };
  for (const [b, texts] of blocks) {
    if (!w.ids.has(b)) w.ids.set(b, ++w.lastId);
    const text = name(b, texts);
    if (!/[\p{L}\p{N}]/u.test(text)) continue;
    /** @type {Record<"plain" | "filled" | "mixed", Row[]>} */
    const kinds = { plain: [], filled: [], mixed: [] };
    for (const n of texts) {
      if (!/[\p{L}\p{N}]/u.test(n.data)) continue;
      const e = /** @type {Element} */ (n.parentElement ?? /** @type {ShadowRoot} */ (n.getRootNode()).host), css = getComputedStyle(e);
      const drawn = e.closest("svg") !== null && e.closest("foreignObject") === null;
      const [r, g, bl, a] = rgb(drawn ? css.fill : css.webkitTextFillColor);
      let alpha = a * (drawn ? +css.fillOpacity : 1), left = 0, top = 0, right = W, bottom = H, blended = false, clipped = false, free = false;
      for (let k = /** @type {Element | null} */ (e); k; k = up(k)) {
        const c = getComputedStyle(k);
        alpha *= +c.opacity;
        blended ||= c.mixBlendMode !== "normal";
        clipped ||= c.backgroundClip === "text" && c.backgroundImage !== "none";
        if (!free && c.overflow !== "visible" && k !== document.body && k !== document.documentElement && c.display !== "inline" && !drawn) {
          const q = k.getBoundingClientRect();
          left = Math.max(left, q.left); top = Math.max(top, q.top); right = Math.min(right, q.right); bottom = Math.min(bottom, q.bottom);
        }
        free ||= c.position === "fixed";
      }
      const how = clipped && a < 0.9 ? "filled" : blended ? "mixed" : "plain";
      if (how !== "filled" && alpha < 0.05) continue;
      range.selectNodeContents(n);
      for (const q of range.getClientRects()) {
        const x = Math.max(q.left, left), y = Math.max(q.top, top), x2 = Math.min(q.right, right), y2 = Math.min(q.bottom, bottom);
        if (x2 - x < 3 || y2 - y < 5 || y2 - y < q.height * 0.7) continue;
        const size = parseFloat(css.fontSize) * (drawn && e instanceof SVGGraphicsElement ? Math.abs(e.getScreenCTM()?.d ?? 1) : 1), bold = +css.fontWeight >= 700;
        const root = /** @type {Document | ShadowRoot} */ (e.getRootNode()), hit = root.elementFromPoint((x + x2) / 2, (y + y2) / 2);
        const onTop = hit !== null && (hit === e || b.contains(hit) || hit.contains(e) && hit !== document.body && hit !== document.documentElement);
        const same = kinds[how].find((l) => Math.min(l.bottom, y2) - Math.max(l.y, y) > (y2 - y) * 0.6 && x - l.right < size * 2 && l.x - x2 < size * 2
          && l.size === size && l.bold === bold && Math.abs(l.alpha - alpha) < 0.01 && l.colour[0] === r && l.colour[1] === g && l.colour[2] === bl);
        if (same) { same.x = Math.min(same.x, x); same.y = Math.min(same.y, y); same.right = Math.max(same.right, x2); same.bottom = Math.max(same.bottom, y2); same.onTop ||= onTop; }
        else kinds[how].push({ x, y, right: x2, bottom: y2, size, bold, colour: [r, g, bl], alpha, onTop });
      }
    }
    for (const how of /** @type {const} */ (["plain", "filled", "mixed"])) if (kinds[how].length) found.push({ id: `${w.ids.get(b)} ${how} ${text}`, text, how, rows: kinds[how] });
  }
  // Words this cannot read. Say so, or the page looks better than anyone knows.
  const skipped = (/** @type {Element} */ e, /** @type {"frame" | "hint" | "styled"} */ how, /** @type {string} */ text, wide = 3, high = 5) => {
    const q = e.getBoundingClientRect();
    if (!/[\p{L}\p{N}]/u.test(text) || q.width < wide || q.height < high || q.right <= 0 || q.bottom <= 0 || q.left >= W || q.top >= H) return;
    if (!e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return;
    if (!w.ids.has(e)) w.ids.set(e, ++w.lastId);
    found.push({ id: `${w.ids.get(e)} ${how} ${text}`, text, how, rows: [{ x: q.left, y: q.top, right: q.right, bottom: q.bottom, size: 16, bold: false, colour: [0, 0, 0], alpha: 1, onTop: true }] });
  };
  for (const root of roots()) for (const e of root.querySelectorAll("*")) {
    if (e instanceof HTMLIFrameElement) skipped(e, "frame", e.title || e.name || (URL.canParse(e.src) && new URL(e.src).host) || "a frame", 100, 50);
    else if ((e instanceof HTMLInputElement || e instanceof HTMLTextAreaElement) && e.placeholder && !e.value) skipped(e, "hint", e.placeholder.replace(/\s+/g, " ").trim());
    else for (const part of ["::before", "::after"]) {
      const css = getComputedStyle(e, part);
      if (css.content === "none" || css.content === "normal" || css.display === "none" || css.visibility !== "visible" || +css.opacity < 0.05) continue;
      skipped(e, "styled", [...css.content.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]).join("").trim());
    }
  }
  // A page without a phone layout is shown shrunk: give places as they are on the glass.
  const v = window.visualViewport, zoom = v?.scale ?? 1;
  if (zoom !== 1) for (const f of found) for (const l of f.rows) { l.x *= zoom; l.y *= zoom; l.right *= zoom; l.bottom *= zoom; }
  return found;
}

/** What scrolls: the page itself, or one large box inside it. */
function scroller() {
  const page = document.scrollingElement ?? document.documentElement;
  const locked = [document.documentElement, document.body].some((e) => /hidden|clip/.test(getComputedStyle(e).overflowY));
  if (page.scrollHeight > innerHeight + 4 && !locked) return page;
  const boxes = [...document.querySelectorAll("*")].filter((e) => e.clientHeight > innerHeight * 0.6 && e.clientWidth > innerWidth * 0.6
    && e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY));
  return boxes.sort((a, b) => b.scrollHeight - a.scrollHeight)[0] ?? page;
}

/** How far the page can scroll, in screens. */
export function screens() { const s = scroller(); return (s.scrollHeight - s.clientHeight) / innerHeight; }

/** @param {number} share 0 to 1 */
export function scrollTo(share) { const s = scroller(); s.scrollTo({ top: (s.scrollHeight - s.clientHeight) * share, behavior: "instant" }); }

/** Waits for some drawn frames, but not for ever on a slow page. @param {number} count @param {number} least @param {number} most milliseconds */
export function frames(count, least, most) {
  const { raf, later } = /** @type {any} */ (window).__stillreads, t0 = performance.now();
  return new Promise((ok) => {
    later(ok, most);
    const go = (/** @type {number} */ n) => (n >= count && performance.now() - t0 >= least ? ok(n) : raf(() => go(n + 1)));
    go(0);
  });
}

/** Waits until fonts are in and nothing new has been fetched for a second. */
export async function loaded() {
  const { later } = /** @type {any} */ (window).__stillreads;
  const wait = (/** @type {number} */ ms) => new Promise((ok) => later(ok, ms));
  for (let i = 0; i < 100 && document.readyState !== "complete"; i++) await wait(300);
  await Promise.race([document.fonts.ready, wait(8000)]);
  let quiet = 0, seen = -1;
  for (let i = 0; i < 80 && quiet < 4; i++) {
    const now = performance.getEntriesByType("resource").length;
    quiet = now === seen ? quiet + 1 : 0;
    seen = now;
    await wait(250);
  }
  const nav = /** @type {PerformanceNavigationTiming | undefined} */ (performance.getEntriesByType("navigation")[0]);
  return { status: nav?.responseStatus ?? 0, complete: document.readyState === "complete" };
}

export const helpers = [roots, scroller];

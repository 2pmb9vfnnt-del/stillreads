import { inflateSync } from "node:zlib";

/** Opens the kind of PNG that Chrome makes: 8 bits, RGB or RGBA, not interlaced. @param {Buffer} file @returns {import("../judge/line.js").Picture} */
export function openPng(file) {
  let w = 0, h = 0, n = 0;
  const parts = [];
  for (let p = 8; p < file.length;) {
    const length = file.readUInt32BE(p), name = file.toString("latin1", p + 4, p + 8), at = p + 8;
    if (name === "IHDR") {
      w = file.readUInt32BE(at); h = file.readUInt32BE(at + 4);
      n = file[at + 9] === 6 ? 4 : file[at + 9] === 2 ? 3 : 0;
      if (!n || file[at + 8] !== 8 || file[at + 12]) throw new Error("not a PNG this can open");
    }
    if (name === "IDAT") parts.push(file.subarray(at, at + length));
    p = at + length + 4;
  }
  const raw = inflateSync(Buffer.concat(parts)), row = w * n, px = new Uint8Array(row * h);
  for (let y = 0; y < h; y++) {
    const from = y * (row + 1) + 1, to = y * row, kind = raw[from - 1];
    for (let i = 0; i < row; i++) {
      const left = i >= n ? px[to + i - n] : 0, up = y ? px[to + i - row] : 0, corner = y && i >= n ? px[to + i - row - n] : 0;
      let guess = 0;
      if (kind === 1) guess = left;
      else if (kind === 2) guess = up;
      else if (kind === 3) guess = (left + up) >> 1;
      else if (kind === 4) {
        const a = Math.abs(up - corner), b = Math.abs(left - corner), c = Math.abs(left + up - 2 * corner);
        guess = a <= b && a <= c ? left : b <= c ? up : corner;
      }
      px[to + i] = raw[from + i] + guess;
    }
  }
  return { w, h, n, px };
}

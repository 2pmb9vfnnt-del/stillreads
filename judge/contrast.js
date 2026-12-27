/** @typedef {[number, number, number]} RGB 0 to 255 */

// The W3C's definition: https://www.w3.org/TR/WCAG22/#dfn-relative-luminance
const LINEAR = Float64Array.from({ length: 256 }, (_, i) => {
  const v = i / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
});

/** How bright a colour looks, 0 to 1. @param {number} r @param {number} g @param {number} b */
export const light = (r, g, b) =>
  0.2126 * LINEAR[Math.round(r)] + 0.7152 * LINEAR[Math.round(g)] + 0.0722 * LINEAR[Math.round(b)];

/** Contrast of two lights, 1 to 21. @param {number} a @param {number} b */
export const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/** The least contrast the W3C asks for (level AA). @param {number} size in CSS pixels @param {boolean} bold */
export const need = (size, bold) => (size >= 24 || (bold && size >= 18.66) ? 3 : 4.5);

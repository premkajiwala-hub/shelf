// Draws a site as a book spine: its main color, a band of its second color at
// the foot, and its name running down it.

import { el } from "./dom.js";
import { COLORS } from "./image.js";

const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contrast = (a, b) => {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
};

// The name takes the band's color when that is easy to read, else black or white.
function letterColor(ground, band) {
  if (contrast(ground, band) >= 4.5) return band;
  return contrast(ground, "#ffffff") > contrast(ground, "#000000") ? "#ffffff" : "#000000";
}

// Two hex colors read from the screenshot, or a stand-in made from the site's
// color names until they have been read.
export function toneOf({ tone, colors = [], shot }) {
  if (tone) return tone;
  const [ground = "white", band] = shot ? colors : [];
  return [COLORS[ground], COLORS[band] ?? (ground === "black" ? "#ffffff" : "#000000")];
}

// How many letters fit on one line of a spine this tall.
const lineLength = (height) => Math.floor((height - 62) / 8.7);

// A longer name makes a thicker spine, so names stay readable.
export const thickness = (title, height) => (title.length > lineLength(height) ? 68 : 46);

// Books differ a little in height. The same site always gets the same height.
export function heightOf(site, tallest) {
  let hash = 7;
  for (const letter of site.id) hash = (hash * 31 + letter.charCodeAt(0)) % 9973;
  return Math.round(tallest * (0.84 + (0.16 * hash) / 9973));
}

export function paint(node, title, [ground, band], height) {
  node.style.setProperty("--ground", ground);
  node.style.setProperty("--band", band);
  node.style.setProperty("--letters", letterColor(ground, band));
  node.style.setProperty("--thick", `${thickness(title, height)}px`);
  node.style.setProperty("--tall", `${height}px`);
}

export function spine(title, tone, height) {
  const longest = Math.floor(lineLength(height) * 1.75);
  const text = title.length > longest ? `${title.slice(0, longest - 1).trimEnd()}…` : title;
  const node = el("span", { className: "spine" }, el("span", { textContent: text }));
  paint(node, title, tone, height);
  return node;
}

// Turns a raw tab capture into a small screenshot plus the colors in it.

const MAX_WIDTH = 1280;

// Change this when colors are read differently, so saved sites are read again.
export const PALETTE = 2;

export async function processCapture(dataUrl) {
  const bitmap = await createImageBitmap(await (await fetch(dataUrl)).blob());
  const scale = Math.min(1, MAX_WIDTH / bitmap.width);
  const canvas = new OffscreenCanvas(
    Math.round(bitmap.width * scale),
    Math.round(bitmap.height * scale),
  );
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const shot = await canvas.convertToBlob({ type: "image/webp", quality: 0.85 });
  return { shot, colors: findColors(bitmap), tone: findTone(bitmap) };
}

// Order here is the order of the ribbons in the gallery.
export const COLORS = {
  red: "#e0322b",
  orange: "#f0801a",
  yellow: "#f5cb1d",
  green: "#2f9e54",
  blue: "#2467e3",
  purple: "#7d46d6",
  pink: "#ee6fa8",
  brown: "#86593a",
  black: "#000000",
  white: "#ffffff",
};

const size = 96;

function readPixels(bitmap) {
  const ctx = new OffscreenCanvas(size, size).getContext("2d");
  ctx.drawImage(bitmap, 0, 0, size, size);
  return ctx.getImageData(0, 0, size, size).data;
}

// The colors a site is filed under: every one that covers a real part of the
// screenshot, three at most. White and black are usually the background, so they
// need more room than a color does. Every screenshot gets at least one.
function findColors(bitmap) {
  const data = readPixels(bitmap);
  const counts = {};
  for (let i = 0; i < data.length; i += 4) {
    const name = nameColor(data[i], data[i + 1], data[i + 2]);
    counts[name] = (counts[name] ?? 0) + 1;
  }
  const names = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
  const needs = (name) => (name === "white" || name === "black" ? 0.2 : 0.05);
  const dominant = names.filter((name) => counts[name] / (size * size) >= needs(name));
  return dominant.length ? dominant.slice(0, 3) : names.slice(0, 1);
}

// The two exact colors a spine is painted with: the screenshot's main color,
// then the strongest color that stands clearly apart from it.
function findTone(bitmap) {
  const data = readPixels(bitmap);
  const groups = new Map();
  for (let i = 0; i < data.length; i += 4) {
    const rgb = [data[i], data[i + 1], data[i + 2]];
    const key = rgb.map((v) => v >> 5).join();
    const group = groups.get(key) ?? { count: 0, sum: [0, 0, 0] };
    group.count++;
    rgb.forEach((v, j) => (group.sum[j] += v));
    groups.set(key, group);
  }
  const found = [...groups.values()]
    .map(({ count, sum }) => ({ count, rgb: sum.map((v) => Math.round(v / count)) }))
    .sort((a, b) => b.count - a.count);

  const main = found[0].rgb;
  const strength = ({ count, rgb }) => count * (40 + Math.max(...rgb) - Math.min(...rgb));
  const [second] = found
    .filter(({ rgb }) => Math.hypot(...rgb.map((v, i) => v - main[i])) > 110)
    .sort((a, b) => strength(b) - strength(a));

  const hex = (rgb) => `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
  const light = main[0] * 0.3 + main[1] * 0.59 + main[2] * 0.11 > 140;
  return [hex(main), second ? hex(second.rgb) : light ? "#000000" : "#ffffff"];
}

// For sites saved by an older version.
export async function readLook(shot) {
  const bitmap = await createImageBitmap(shot);
  return { colors: findColors(bitmap), tone: findTone(bitmap) };
}

export function nameColor(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const chroma = max - min;
  const light = (max + min) / 510;

  // Greys and very pale tints count as white or black, whichever is nearer.
  if (chroma < (light > 0.75 ? 45 : 30)) return light >= 0.5 ? "white" : "black";
  if (light < 0.14 && chroma < 40) return "black";

  let hue;
  if (max === r) hue = ((g - b) / chroma + 6) % 6;
  else if (max === g) hue = (b - r) / chroma + 2;
  else hue = (r - g) / chroma + 4;
  hue *= 60;

  // Dark or muted oranges, such as taupe, read as brown.
  if (hue >= 12 && hue < 45 && (light < 0.42 || (chroma < 70 && light < 0.65))) return "brown";
  if (hue < 12 || hue >= 345) return light > 0.72 ? "pink" : "red";
  if (hue < 42) return "orange";
  if (hue < 68) return "yellow";
  if (hue < 168) return "green";
  if (hue < 252) return "blue";
  if (hue < 292) return "purple";
  return "pink";
}

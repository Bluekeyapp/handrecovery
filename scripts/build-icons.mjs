// Renders the PNG icons and the iPhone 15 Pro launch screen from public/icons/icon.svg.
import sharp from "sharp";
import { readFileSync } from "node:fs";
const dir = "public/icons/", svg = readFileSync(dir + "icon.svg", "utf8"), BG = "#F7FAF8";
const square = svg.replace(' rx="112"', "");
const mark = svg.replace(/<rect width="512"[^>]*\/>/, "");
const png = (s, size) => sharp(Buffer.from(s), { density: 72 * Math.max(1, size / 512) }).resize(size, size);
await png(svg, 192).png().toFile(dir + "icon-192.png");
await png(svg, 512).png().toFile(dir + "icon-512.png");
await png(square, 180).flatten({ background: BG }).png().toFile(dir + "apple-touch-icon.png");
const on = async (w, h, size, file, bg = BG, art = mark) => sharp({ create: { width: w, height: h, channels: 3, background: bg } }).composite([{ input: await png(art, size).png().toBuffer() }]).png({ palette: true }).toFile(dir + file);
await on(512, 512, 410, "icon-maskable-512.png");
await on(1179, 2556, 520, "splash-iphone15pro.png");
await on(1179, 2556, 520, "splash-iphone15pro-dark.png", "#0E1310", mark.replaceAll("#131A16", "#EEF4F0").replaceAll("#17593A", "#6CC795"));

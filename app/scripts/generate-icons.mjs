/**
 * generate-icons.mjs
 * Renders public/favicon.svg → the PNG icons referenced by index.html and
 * site.webmanifest (favicon-16.png, favicon-32.png, apple-touch-icon.png).
 * Requires: npm install -D sharp
 *
 * Usage: npm run generate:icons
 */

import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");
const srcSvg = resolve(root, "public", "favicon.svg");

if (!existsSync(srcSvg)) {
  console.error("❌  public/favicon.svg not found");
  process.exit(1);
}

const svg = readFileSync(srcSvg, "utf8");
// Apple touch icons must be full-bleed and opaque — iOS applies its own
// corner mask, so drop the rounded corners for that variant.
const svgSquare = svg.replace('rx="12"', 'rx="0"');

const targets = [
  { out: "favicon-16.png", size: 16, src: svg },
  { out: "favicon-32.png", size: 32, src: svg },
  { out: "apple-touch-icon.png", size: 180, src: svgSquare },
];

try {
  const { default: sharp } = await import("sharp");
  for (const t of targets) {
    const outPath = resolve(root, "public", t.out);
    await sharp(Buffer.from(t.src), { density: 300 })
      .resize(t.size, t.size)
      .png({ compressionLevel: 9 })
      .toFile(outPath);
    console.log(`✅  public/${t.out} generated (${t.size}×${t.size})`);
  }
} catch (e) {
  if (e.code === "ERR_MODULE_NOT_FOUND" || e.message.includes("Cannot find package 'sharp'")) {
    console.warn("⚠️  sharp not installed. Run: npm install -D sharp");
    console.warn("   Then re-run: npm run generate:icons");
  } else {
    throw e;
  }
}

/**
 * generate-og-image.mjs
 * Converts public/og-image.svg → public/og-image.png (1200×630)
 * Requires: npm install -D sharp
 *
 * Usage: npm run generate:og
 */

import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");
const srcSvg = resolve(root, "public", "og-image.svg");
const outPng = resolve(root, "public", "og-image.png");

if (!existsSync(srcSvg)) {
  console.error("❌  public/og-image.svg not found");
  process.exit(1);
}

try {
  const { default: sharp } = await import("sharp");
  const svg = readFileSync(srcSvg);
  await sharp(svg)
    .resize(1200, 630)
    .png({ quality: 95, compressionLevel: 9 })
    .toFile(outPng);
  console.log("✅  public/og-image.png generated (1200×630)");
} catch (e) {
  if (e.code === "ERR_MODULE_NOT_FOUND" || e.message.includes("Cannot find package 'sharp'")) {
    console.warn("⚠️  sharp not installed. Run: npm install -D sharp");
    console.warn("   Then re-run: npm run generate:og");
    console.warn("   Alternatively, manually export og-image.svg to og-image.png (1200×630) using Figma, Inkscape, or https://svgpng.com");
  } else {
    throw e;
  }
}

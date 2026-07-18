// Rasterizes the Blocky SVG into a macOS .icns (and a fallback icon.png).
// Uses sharp to render the vector at each required size, then iconutil (native
// on macOS) to assemble the .icns.

import sharp from "sharp";
import { execSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const svg = path.join(root, "assets", "blocky.svg");
const buildDir = path.join(root, "build");
const iconset = path.join(buildDir, "icon.iconset");

const SIZES = [
  ["icon_16x16.png", 16],
  ["icon_16x16@2x.png", 32],
  ["icon_32x32.png", 32],
  ["icon_32x32@2x.png", 64],
  ["icon_128x128.png", 128],
  ["icon_128x128@2x.png", 256],
  ["icon_256x256.png", 256],
  ["icon_256x256@2x.png", 512],
  ["icon_512x512.png", 512],
  ["icon_512x512@2x.png", 1024],
];

mkdirSync(buildDir, { recursive: true });
rmSync(iconset, { recursive: true, force: true });
mkdirSync(iconset, { recursive: true });

// density high enough that the vector rasterizes crisply before downscaling.
for (const [name, size] of SIZES) {
  await sharp(svg, { density: 512 })
    .resize(size, size)
    .png()
    .toFile(path.join(iconset, name));
}

// Fallback PNG used for the dev window / Linux / tray.
await sharp(svg, { density: 512 })
  .resize(1024, 1024)
  .png()
  .toFile(path.join(buildDir, "icon.png"));

execSync(`iconutil -c icns "${iconset}" -o "${path.join(buildDir, "icon.icns")}"`, {
  stdio: "inherit",
});
rmSync(iconset, { recursive: true, force: true });

console.log("✓ build/icon.icns + build/icon.png gerados");

// SPDX-License-Identifier: MIT
// "Slurp Protocol: Zero-G Ramen" — a cheerful corgi astronaut slurping
// instant ramen in zero gravity beside a window overlooking Earth.
// The program validates the bundled picture and copies it to the output
// directory as entry.png. Node standard library only.

import { copyFileSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const MAX_BYTES = 1_048_576; // 1 MiB gate limit
const EXPECTED_WIDTH = 1024;
const EXPECTED_HEIGHT = 1024;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function fail(message: string): never {
  throw new Error(`entry.png validation failed: ${message}`);
}

function validatePng(path: string): void {
  const size = statSync(path).size;
  if (size === 0) fail("file is empty");
  if (size > MAX_BYTES) fail(`file is ${size} bytes, over the 1 MiB limit`);

  const data = readFileSync(path);
  if (data.length < 33) fail("file is too short to hold a PNG header");

  for (let i = 0; i < PNG_SIGNATURE.length; i++) {
    if (data[i] !== PNG_SIGNATURE[i]) fail("missing PNG signature");
  }

  // First chunk must be IHDR: length (4) + type "IHDR" + width + height.
  const ihdrLength = data.readUInt32BE(8);
  const ihdrType = data.toString("ascii", 12, 16);
  if (ihdrType !== "IHDR" || ihdrLength !== 13) {
    fail("first chunk is not a 13-byte IHDR");
  }

  const width = data.readUInt32BE(16);
  const height = data.readUInt32BE(20);
  if (width !== EXPECTED_WIDTH || height !== EXPECTED_HEIGHT) {
    fail(`dimensions are ${width}x${height}, expected 1024x1024`);
  }

  // IHDR payload after width/height: bit depth then colour type.
  // Reject implausible values so a corrupt header cannot slip through.
  const bitDepth = data[24];
  const colourType = data[25];
  if (![1, 2, 4, 8, 16].includes(bitDepth)) {
    fail(`implausible IHDR bit depth ${bitDepth}`);
  }
  if (![0, 2, 3, 4, 6].includes(colourType)) {
    fail(`implausible IHDR colour type ${colourType}`);
  }

  // A whole PNG ends with the IEND chunk.
  const tail = data.subarray(data.length - 12);
  if (tail.toString("ascii", 4, 8) !== "IEND") {
    fail("missing IEND chunk, file may be truncated");
  }
}

function main(): void {
  const here = dirname(fileURLToPath(import.meta.url));
  const source = join(here, "entry.png");
  validatePng(source);

  const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
  mkdirSync(outputDir, { recursive: true });
  const destination = join(outputDir, "entry.png");
  copyFileSync(source, destination);
  console.log(`wrote ${destination} (${statSync(destination).size} bytes)`);
}

main();

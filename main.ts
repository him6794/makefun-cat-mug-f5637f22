// The Cat Clearly Did Not Knock Over That Mug (v3) — storybook watercolor & ink
// illustration of a plump grey British Shorthair beside a spilled sunny-yellow mug.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const assetPath = join(here, 'asset.jpg');
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const MAX_BYTES = 1_048_576;
const imageBytes = readFileSync(assetPath);
if (imageBytes.length < 4 || imageBytes.length > MAX_BYTES) {
  throw new Error(`entry.jpg size ${imageBytes.length} out of range (4..${MAX_BYTES})`);
}
const hasSoi = imageBytes[0] === 0xff && imageBytes[1] === 0xd8;
const hasEoi =
  imageBytes[imageBytes.length - 2] === 0xff && imageBytes[imageBytes.length - 1] === 0xd9;
if (!hasSoi || !hasEoi) {
  throw new Error('asset.jpg is missing valid JPEG SOI/EOI markers');
}

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'entry.jpg'), imageBytes);

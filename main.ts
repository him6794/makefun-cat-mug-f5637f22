import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync as zlibDeflate } from 'node:zlib';

// One original picture: an orange tabby cat sitting upright, wide-eyed and innocent,
// beside a mug knocked on its side with coffee spilled across the floor. The cat
// clearly did not knock over that mug. Drawn with a tiny software rasterizer
// (no image libraries) and encoded as a real PNG with zlib.
const W = 1024;
const H = 1024;
const px = new Uint8Array(W * H * 3);

function set(x: number, y: number, r: number, g: number, b: number) {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = r; px[i + 1] = g; px[i + 2] = b;
}

function fillRect(x0: number, y0: number, x1: number, y1: number, r: number, g: number, b: number) {
  for (let y = Math.max(0, y0); y < Math.min(H, y1); y++) {
    for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) set(x, y, r, g, b);
  }
}

function circle(cx: number, cy: number, rad: number, r: number, g: number, b: number) {
  for (let y = Math.max(0, cy - rad); y <= Math.min(H - 1, cy + rad); y++) {
    for (let x = Math.max(0, cx - rad); x <= Math.min(W - 1, cx + rad); x++) {
      if ((x - cx) * (x - cx) + (y - cy) * (y - cy) <= rad * rad) set(x, y, r, g, b);
    }
  }
}

function ellipse(cx: number, cy: number, rx: number, ry: number, r: number, g: number, b: number) {
  for (let y = Math.max(0, cy - ry); y <= Math.min(H - 1, cy + ry); y++) {
    for (let x = Math.max(0, cx - rx); x <= Math.min(W - 1, cx + rx); x++) {
      if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) set(x, y, r, g, b);
    }
  }
}

function line(x0: number, y0: number, x1: number, y1: number, w: number, r: number, g: number, b: number) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 0; i <= steps; i++) {
    const t = steps === 0 ? 0 : i / steps;
    const x = Math.round(x0 + (x1 - x0) * t);
    const y = Math.round(y0 + (y1 - y0) * t);
    for (let dy = -Math.floor(w / 2); dy <= Math.floor(w / 2); dy++) {
      for (let dx = -Math.floor(w / 2); dx <= Math.floor(w / 2); dx++) set(x + dx, y + dy, r, g, b);
    }
  }
}

// Deterministic PRNG for wood grain and coffee splashes.
let seed = 0x51f2707b;
function rnd() {
  seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
  return (seed >>> 0) / 4294967296;
}

// --- Background: a kitchen wall above, wooden floor below ---
fillRect(0, 0, W, 560, 214, 205, 188); // warm plaster wall
fillRect(0, 560, W, H, 150, 108, 66);  // wooden floor
for (let y = 560; y < H; y += 64) {    // floorboard seams
  line(0, y, W, y, 3, 110, 76, 44);
}
for (let i = 0; i < 240; i++) {        // wood grain streaks
  const y = 570 + Math.floor(rnd() * (H - 570));
  const x = Math.floor(rnd() * (W - 200));
  line(x, y, x + 80 + Math.floor(rnd() * 120), y + 2 - Math.floor(rnd() * 4), 2, 128, 90, 52);
}
fillRect(0, 548, W, 560, 96, 66, 38);  // skirting board
// A framed "good cat" poster on the wall, for comedic context.
fillRect(120, 90, 360, 330, 60, 45, 30);
fillRect(132, 102, 348, 318, 238, 232, 218);
circle(240, 190, 52, 240, 150, 60);
ellipse(240, 270, 70, 22, 240, 150, 60);

// --- The knocked-over mug (right side, on its side) ---
// Coffee puddle spilling from the mug, with droplets.
ellipse(760, 880, 190, 45, 96, 60, 32);
ellipse(640, 860, 90, 28, 110, 70, 38);
ellipse(880, 905, 80, 24, 88, 54, 28);
for (let i = 0; i < 14; i++) {
  circle(600 + rnd() * 340, 830 + rnd() * 90, 4 + rnd() * 7, 96, 60, 32);
}
// The mug lying on its side, opening facing left, handle up.
ellipse(800, 800, 130, 95, 200, 48, 48); // body (red mug)
ellipse(800, 800, 112, 82, 215, 60, 60);
ellipse(672, 800, 30, 92, 150, 30, 30);  // opening rim, dark inside
ellipse(672, 800, 18, 84, 96, 60, 32);   // coffee in the opening
// Handle sticking up from the side of the mug.
ellipse(905, 730, 30, 55, 200, 48, 48);
ellipse(905, 730, 16, 42, 110, 20, 20);
// Steam curls rising from the spilled coffee.
for (let i = 0; i < 3; i++) {
  const bx = 700 + i * 55;
  for (let t = 0; t < 45; t++) {
    const x = Math.round(bx + Math.sin(t / 6) * 10);
    const y = 840 - t * 3;
    set(x, y, 235, 238, 245);
    set(x + 1, y, 235, 238, 245);
  }
}
// A second, upright mug on the floor behind, untouched and full.
ellipse(990, 700, 55, 70, 60, 120, 180);
ellipse(990, 660, 55, 18, 235, 238, 245);
ellipse(930, 700, 16, 34, 60, 120, 180);

// --- The cat: sitting upright, wide-eyed, entirely innocent ---
// Tail curling around in front, stripes visible.
for (let a = 0; a < 3600; a++) {
  const th = (a / 3600) * Math.PI * 2;
  const x = Math.round(430 + Math.cos(th) * 190);
  const y = Math.round(880 + Math.sin(th) * 45);
  if (x >= 0 && x < W && y >= 0 && y < H) set(x, y, 240, 150, 60);
}
for (let a = 0; a < 3600; a += 8) { // tail stripes
  const th = (a / 3600) * Math.PI * 2;
  if (Math.sin(th * 3) > 0.4) {
    const x = Math.round(430 + Math.cos(th) * 190);
    const y = Math.round(880 + Math.sin(th) * 45);
    set(x, y, 180, 95, 40);
  }
}
// Body: sitting cat, orange tabby.
ellipse(380, 720, 190, 180, 240, 150, 60);
ellipse(380, 720, 150, 140, 215, 120, 45); // shadowed flank
// Tabby stripes across the back.
for (const sx of [250, 290, 330, 370, 410, 450]) {
  line(sx, 600, sx + 14, 660, 10, 180, 95, 40);
  line(sx + 6, 660, sx + 20, 720, 8, 180, 95, 40);
}
// Front paws held neatly together, up front like a good cat.
ellipse(320, 850, 42, 30, 240, 150, 60);
ellipse(440, 850, 42, 30, 240, 150, 60);
line(310, 860, 330, 860, 3, 180, 95, 40);
line(310, 872, 330, 872, 3, 180, 95, 40);
line(430, 860, 450, 860, 3, 180, 95, 40);
line(430, 872, 450, 872, 3, 180, 95, 40);
// Head: round orange face, big upright ears, guilty-innocent stare.
ellipse(380, 440, 145, 130, 240, 150, 60);
ellipse(300, 350, 38, 60, 240, 150, 60);  // left ear
ellipse(460, 350, 38, 60, 240, 150, 60);  // right ear
ellipse(300, 358, 18, 34, 255, 210, 180);  // inner ear
ellipse(460, 358, 18, 34, 255, 210, 180);
ellipse(380, 470, 66, 48, 255, 225, 195);  // muzzle
circle(380, 492, 16, 60, 45, 45);           // nose
// Wide innocent eyes staring straight at the viewer.
circle(335, 420, 18, 30, 25, 25);
circle(425, 420, 18, 30, 25, 25);
circle(338, 416, 6, 255, 255, 255);
circle(428, 416, 6, 255, 255, 255);
circle(340, 430, 3, 255, 255, 255);
circle(430, 430, 3, 255, 255, 255);
// Raised eyebrows: pure bewilderment.
line(315, 392, 352, 386, 4, 180, 95, 40);
line(408, 386, 445, 392, 4, 180, 95, 40);
// Tiny worried "o" mouth.
circle(380, 512, 7, 60, 45, 45);
// Whiskers fanning out from the muzzle.
for (const [wx, wy] of [[310, 480], [315, 495], [312, 510], [450, 480], [445, 495], [448, 510]] as const) {
  line(345, wy, wx, wy - 4, 3, 250, 245, 240);
  line(415, wy, wx, wy - 4, 3, 250, 245, 240);
}
// Head stripes: the classic tabby "M".
for (const hx of [340, 365, 395, 420]) line(hx, 330, hx + 6, 375, 7, 180, 95, 40);

// A white label on the mug body so it reads as a proper mug, not a barrel.
fillRect(770, 770, 880, 830, 245, 240, 230);
line(770, 800, 880, 800, 4, 200, 48, 48);
// A "?" drawn in the air by a thought bubble: the cat has no idea what happened.
circle(200, 180, 46, 250, 250, 250);
circle(172, 244, 16, 250, 250, 250);
circle(152, 282, 10, 250, 250, 250);
line(196, 158, 196, 196, 10, 60, 60, 70);
circle(196, 214, 7, 60, 60, 70);

// --- PNG encoding (signature, IHDR, IDAT, IEND) ---
function crc32(buf: Buffer) {
  let table: number[] | null = null;
  if (!table) {
    table = [];
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (const b of buf) c = table[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 2; // color type RGB
const raw = Buffer.alloc((W * 3 + 1) * H);
for (let y = 0; y < H; y++) {
  raw[y * (W * 3 + 1)] = 0; // filter: none
  raw.set(px.subarray(y * W * 3, (y + 1) * W * 3), y * (W * 3 + 1) + 1);
}
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', ihdr),
  chunk('IDAT', zlibDeflate(raw)),
  chunk('IEND', Buffer.alloc(0)),
]);

const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
mkdirSync(outDir, { recursive: true });
writeFileSync(outDir + '/entry.png', png);
console.error(`cat-mug: wrote entry.png (${png.length} bytes)`);

// The Cat Clearly Did Not Knock Over That Mug (v2) — fluffy grey British Shorthair
// sitting innocently beside a toppled sunny-yellow mug on a woven rug.
// Pure TypeScript anti-aliased SDF software renderer + zlib PNG encoder (no deps).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

const W = 1024;
const H = 1024;
const buf = new Float32Array(W * H * 3);

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
const hex = (s: string): [number, number, number] => {
  const n = parseInt(s.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
function blend(x: number, y: number, col: [number, number, number], a: number) {
  if (a <= 0 || x < 0 || y < 0 || x >= W || y >= H) return;
  const al = a > 1 ? 1 : a;
  const i = (y * W + x) * 3;
  buf[i] = buf[i] * (1 - al) + col[0] * al;
  buf[i + 1] = buf[i + 1] * (1 - al) + col[1] * al;
  buf[i + 2] = buf[i + 2] * (1 - al) + col[2] * al;
}
function vgrad(c0: [number, number, number], c1: [number, number, number], y0 = 0, y1 = H) {
  for (let y = Math.max(0, y0 | 0); y < Math.min(H, y1 | 0); y++) {
    const t = clamp01((y - y0) / (y1 - y0));
    const r = lerp(c0[0], c1[0], t), g = lerp(c0[1], c1[1], t), b = lerp(c0[2], c1[2], t);
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3;
      buf[i] = r; buf[i + 1] = g; buf[i + 2] = b;
    }
  }
}
function rectAA(x0: number, y0: number, x1: number, y1: number, col: [number, number, number], alpha = 1, rad = 0) {
  const cx = (x0 + x1) * 0.5, cy = (y0 + y1) * 0.5;
  const hw = (x1 - x0) * 0.5 - rad, hh = (y1 - y0) * 0.5 - rad;
  for (let y = Math.max(0, Math.floor(y0 - 2)); y <= Math.min(H - 1, Math.ceil(y1 + 2)); y++) {
    for (let x = Math.max(0, Math.floor(x0 - 2)); x <= Math.min(W - 1, Math.ceil(x1 + 2)); x++) {
      const qx = Math.abs(x - cx) - hw, qy = Math.abs(y - cy) - hh;
      const d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rad;
      const cov = clamp01(0.5 - d);
      if (cov > 0) blend(x, y, col, cov * alpha);
    }
  }
}
function ellipseAA(cx: number, cy: number, rx: number, ry: number, col: [number, number, number], alpha = 1, rot = 0, soft = 1.2) {
  const c = Math.cos(-rot), s = Math.sin(-rot);
  const pad = Math.max(rx, ry) + soft + 3;
  for (let y = Math.max(0, Math.floor(cy - pad)); y <= Math.min(H - 1, Math.ceil(cy + pad)); y++) {
    for (let x = Math.max(0, Math.floor(cx - pad)); x <= Math.min(W - 1, Math.ceil(cx + pad)); x++) {
      const dx = x - cx, dy = y - cy;
      const dist = Math.hypot((dx * c - dy * s) / rx, (dx * s + dy * c) / ry);
      const d = (dist - 1) * Math.min(rx, ry);
      const cov = smoothstep(soft * 0.5, -soft * 0.5, d);
      if (cov > 0) blend(x, y, col, cov * alpha);
    }
  }
}
function capsuleAA(x0: number, y0: number, x1: number, y1: number, rad: number, col: [number, number, number], alpha = 1, soft = 1.2) {
  const pad = rad + soft + 3;
  const vx = x1 - x0, vy = y1 - y0, len2 = vx * vx + vy * vy || 1;
  for (let y = Math.max(0, Math.floor(Math.min(y0, y1) - pad)); y <= Math.min(H - 1, Math.ceil(Math.max(y0, y1) + pad)); y++) {
    for (let x = Math.max(0, Math.floor(Math.min(x0, x1) - pad)); x <= Math.min(W - 1, Math.ceil(Math.max(x0, x1) + pad)); x++) {
      const t = clamp01(((x - x0) * vx + (y - y0) * vy) / len2);
      const d = Math.hypot(x - (x0 + vx * t), y - (y0 + vy * t)) - rad;
      const cov = smoothstep(soft * 0.5, -soft * 0.5, d);
      if (cov > 0) blend(x, y, col, cov * alpha);
    }
  }
}
function polyAA(pts: [number, number][], col: [number, number, number], alpha = 1) {
  let minY = H, maxY = 0, minX = W, maxX = 0;
  for (const [x, y] of pts) {
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  for (let y = Math.max(0, Math.floor(minY - 1)); y <= Math.min(H - 1, Math.ceil(maxY + 1)); y++) {
    for (let x = Math.max(0, Math.floor(minX - 1)); x <= Math.min(W - 1, Math.ceil(maxX + 1)); x++) {
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i], [xj, yj] = pts[j];
        if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
      }
      if (inside) blend(x, y, col, alpha);
    }
  }
}

// 1. Warm buttercream wall, sunlit window on left, baseboard, hardwood floor & woven rug
vgrad(hex('#efe6d2'), hex('#dfd2b6'), 0, 560);
// Sunny cozy window & leafy potted sill plant on left wall
rectAA(110, 95, 390, 420, hex('#f8f4ea'), 1, 10);
rectAA(132, 117, 368, 398, hex('#c7e4f2'), 1, 4);
ellipseAA(210, 190, 60, 26, hex('#ffffff'), 0.8);
rectAA(244, 117, 256, 398, hex('#f8f4ea'));
rectAA(132, 256, 368, 268, hex('#f8f4ea'));
// Diagonal warm sunlight slab across rug & mug
polyAA([[132, 117], [368, 117], [560, 680], [220, 680]], hex('#fff8dc'), 0.14);
rectAA(95, 412, 405, 434, hex('#ede4d2'), 1, 4);
// Tiny potted trailing fern on right wall shelf for balance
rectAA(740, 230, 930, 246, hex('#b08358'), 1, 4);
rectAA(790, 178, 845, 230, hex('#c96a48'), 1, 6);
ellipseAA(818, 154, 34, 28, hex('#5d8c60'));
ellipseAA(792, 168, 20, 24, hex('#72a375'), 1, -0.4);
ellipseAA(845, 168, 20, 24, hex('#4f7d52'), 1, 0.4);
rectAA(0, 540, W, 580, hex('#f7f2e6'));
rectAA(0, 578, W, 586, hex('#c5b89e'));
vgrad(hex('#b8895a'), hex('#8a5e35'), 586, H);
for (let i = 0; i < 14; i++) {
  const gy = 620 + i * 30;
  capsuleAA(-10, gy, W + 10, gy, 2, hex('#6d4623'), 0.16);
}
// Cozy cream-and-terracotta rug under cat and spill
ellipseAA(512, 790, 440, 165, hex('#c46848'), 0.92);
ellipseAA(512, 790, 404, 142, hex('#ebd9be'), 0.9);
ellipseAA(512, 790, 360, 118, hex('#b85c3d'), 0.25);

// 2. Contact shadows
ellipseAA(685, 760, 152, 34, hex('#3b2216'), 0.35, 0, 14);
ellipseAA(310, 770, 165, 32, hex('#3b2216'), 0.36, 0, 12);

// 3. Dramatic spilled coffee puddle spreading across the woven rug (LEFT side!)
ellipseAA(365, 790, 195, 72, hex('#341b0f'), 0.94, -0.08, 4);
ellipseAA(240, 825, 95, 42, hex('#2e170c'), 0.9, 0.14, 4);
ellipseAA(490, 835, 115, 48, hex('#381e11'), 0.92, -0.1, 4);
ellipseAA(370, 875, 125, 36, hex('#2e170c'), 0.88, 0.05, 4);
// Glossy specular sheen on fresh coffee
ellipseAA(330, 772, 68, 12, hex('#7c523b'), 0.55, -0.06, 5);
ellipseAA(445, 820, 40, 8, hex('#7c523b'), 0.45, 0.08, 4);
// Little brown coffee splash droplets beside the innocent grey cat
for (const [dx, dy, dr] of [[565, 768, 8], [592, 795, 6], [538, 742, 5], [610, 755, 4]]) {
  ellipseAA(dx, dy, dr * 1.25, dr * 0.72, hex('#3d2213'), 0.92);
}

// 4. Knocked-over bright sunny-yellow ceramic mug lying on its side (flush handle!)
capsuleAA(282, 654, 242, 610, 15, hex('#e8b225'));
capsuleAA(242, 610, 204, 626, 15, hex('#d49e1c'));
capsuleAA(204, 626, 224, 678, 15, hex('#d49e1c'));
capsuleAA(272, 650, 242, 624, 7, hex('#ebd9be'));
polyAA([[392, 624], [218, 672], [254, 792], [428, 744]], hex('#f2be35'));
polyAA([[428, 744], [254, 792], [268, 800], [434, 752]], hex('#cc981b'));
capsuleAA(382, 648, 236, 690, 12, hex('#fae084'), 0.7, 5);
ellipseAA(412, 684, 34, 62, hex('#faf6eb'), 1, -0.25);
ellipseAA(408, 686, 24, 49, hex('#402212'), 1, -0.25);
// Active drip falling out of the mug lip
capsuleAA(418, 740, 412, 774, 13, hex('#341b0f'), 0.96);

// 5. Innocent Fluffy Grey British Shorthair Cat (RIGHT side, gazing calmly up-right!)
capsuleAA(810, 725, 882, 672, 26, hex('#6d7682'));
capsuleAA(882, 672, 855, 592, 24, hex('#5e6773'));
// Round plush grey body
ellipseAA(690, 580, 150, 178, hex('#757f8c'));
ellipseAA(674, 608, 90, 128, hex('#9da6b3'), 0.9);
// Neatly tucked fluffy paws
ellipseAA(646, 742, 40, 22, hex('#b7bfca'));
ellipseAA(726, 742, 40, 22, hex('#b7bfca'));
for (const lx of [634, 654, 714, 734]) capsuleAA(lx, 738, lx, 756, 2, hex('#5e6773'), 0.75);
// Telltale coffee pawprint right near the puddle
ellipseAA(580, 772, 13, 8, hex('#432414'), 0.72);
for (const [tx, ty] of [[568, 758], [580, 754], [593, 759]]) ellipseAA(tx, ty, 4, 4, hex('#432414'), 0.72);
// Iconic round chubby British Shorthair cheeks & head
ellipseAA(684, 368, 146, 122, hex('#757f8c'));
ellipseAA(684, 392, 158, 92, hex('#848e9c'));
// Short round ears
polyAA([[566, 304], [552, 200], [642, 264]], hex('#757f8c'));
polyAA([[580, 290], [570, 226], [626, 266]], hex('#d7a8ae'));
polyAA([[726, 262], [812, 198], [800, 304]], hex('#757f8c'));
polyAA([[742, 266], [796, 224], [786, 290]], hex('#d7a8ae'));
// Plush muzzle cushions
ellipseAA(652, 412, 46, 35, hex('#cfd5de'));
ellipseAA(716, 412, 46, 35, hex('#cfd5de'));
// Huge round amber copper eyes glancing innocently up-right ("never touched it")
for (const ex of [630, 738]) {
  ellipseAA(ex, 356, 36, 36, hex('#fffdf8'));
  ellipseAA(ex + 5, 352, 27, 27, hex('#d48b28'));
  ellipseAA(ex + 7, 350, 17, 17, hex('#1a1615'));
  ellipseAA(ex - 2, 340, 9, 9, hex('#ffffff'));
  ellipseAA(ex + 13, 360, 4, 4, hex('#ffffff'), 0.9);
}
// Tiny charcoal-pink nose, subtle rosy blush & sweet calm smile
ellipseAA(606, 404, 22, 11, hex('#e3a2a8'), 0.35);
ellipseAA(762, 404, 22, 11, hex('#e3a2a8'), 0.35);
ellipseAA(684, 400, 14, 9, hex('#8a6b73'));
capsuleAA(684, 408, 684, 422, 2.5, hex('#3a3e45'));
capsuleAA(684, 422, 668, 428, 2.5, hex('#3a3e45'));
capsuleAA(684, 422, 700, 428, 2.5, hex('#3a3e45'));
// Delicate whiskers
for (const dy of [-9, 0, 9]) {
  capsuleAA(614, 410 + dy * 0.4, 520, 400 + dy * 2, 1.8, hex('#f3f1ec'), 0.85);
  capsuleAA(754, 410 + dy * 0.4, 848, 400 + dy * 2, 1.8, hex('#f3f1ec'), 0.85);
}

// Gentle vignette
for (let y = 0; y < H; y++) {
  const ny = (y / H - 0.5) * 2;
  for (let x = 0; x < W; x++) {
    const nx = (x / W - 0.5) * 2;
    const v = 1 - 0.14 * smoothstep(0.6, 1.38, Math.hypot(nx, ny));
    const i = (y * W + x) * 3;
    buf[i] *= v; buf[i + 1] *= v; buf[i + 2] *= v;
  }
}

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  crcTable[n] = c >>> 0;
}
const crc32 = (data: Buffer) => {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = crcTable[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type: string, data: Buffer) => {
  const t = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
};
const raw = Buffer.alloc((W * 3 + 1) * H);
for (let y = 0; y < H; y++) {
  raw[y * (W * 3 + 1)] = 0;
  for (let x = 0; x < W; x++) {
    const si = (y * W + x) * 3, di = y * (W * 3 + 1) + 1 + x * 3;
    raw[di] = Math.max(0, Math.min(255, Math.round(buf[si])));
    raw[di + 1] = Math.max(0, Math.min(255, Math.round(buf[si + 1])));
    raw[di + 2] = Math.max(0, Math.min(255, Math.round(buf[si + 2])));
  }
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2;
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', ihdr),
  chunk('IDAT', deflateSync(raw, { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
]);
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'entry.png'), png);

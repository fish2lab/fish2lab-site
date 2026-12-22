// 制品区的纸纹：三张 512 px 见方的无缝 WebP（CSS 里按 256px 铺，视网膜屏一比一）。
// 做法照 sukima-book web/core/paper.js 的 grain()：逐像素的细颗粒（r·r 偏向亮端），加一层短棉纤维，
// 再叠一层很淡的云状起伏，像棉浆纸（Photo Rag）对着光看的样子。纤维按 512 取模画，左右上下接缝对得上。
//   node scripts/sukima/make-paper.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import sharp from 'sharp';

const N = 512;
const WEBP_QUALITY = 65;
const WEBP_EFFORT = 6;
const MAX_LIGHT_MODE_BYTES = 20 * 1024;
const MAX_CIE_L_DEVIATION = 5.0;
const OUT = new URL('../../src/components/sukima/woodcut/assets/', import.meta.url);

function rng(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** 周期为 N 的云：几组整数频率的正弦叠加，天然无缝（频率随 N 等比减半，保持像素波长不变） */
function cloud(r) {
  const waves = Array.from({ length: 14 }, () => ({ fx: 1 + Math.floor(r() * 3), fy: 1 + Math.floor(r() * 3), p: r() * 6.283, a: 0.3 + r() }));
  const sum = waves.reduce((t, w) => t + w.a, 0);
  return (x, y) => waves.reduce((t, w) => t + w.a * Math.sin(((w.fx * x + w.fy * y) / N) * 6.283 + w.p), 0) / sum;
}

function rgbToL(r, g, b) {
  const lin = (c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const y = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return y > 0.008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y;
}

/**
 * base：纸色 [r, g, b]；grain：颗粒深度（0..255）；fibre：纤维颜色和数量；light：反相（墨底上的纤维是亮的）
 */
function tile({ base, grain, mottle, fibres, fibreCol, fibreAlpha, seed, light = false }) {
  const r = rng(seed);
  const buf = new Float32Array(N * N * 3);
  const cl = cloud(r);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 3;
      const g = r() * r() * grain;
      const m = cl(x, y) * mottle;
      const d = light ? g * 0.6 + m : -g + m;
      buf[i] = base[0] + d;
      buf[i + 1] = base[1] + d - (light ? 0 : g * 0.04);
      buf[i + 2] = base[2] + d - (light ? 0 : g * 0.12);
    }
  // 纤维：二次曲线，沿线按半像素步长双线性地点上去
  const splat = (x, y, a) => {
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    for (const [dx, dy, w] of [[0, 0, (1 - fx) * (1 - fy)], [1, 0, fx * (1 - fy)], [0, 1, (1 - fx) * fy], [1, 1, fx * fy]]) {
      const px = (((x0 + dx) % N) + N) % N, py = (((y0 + dy) % N) + N) % N, i = (py * N + px) * 3, k = a * w;
      for (let c = 0; c < 3; c++) buf[i + c] += (fibreCol[c] - buf[i + c]) * k;
    }
  };
  for (let f = 0; f < fibres; f++) {
    const x = r() * N, y = r() * N, ang = r() * 6.283, L = 8 + r() * 34, bend = (r() - 0.5) * 1.4;
    const mx = x + Math.cos(ang + bend) * L * 0.5, my = y + Math.sin(ang + bend) * L * 0.5;
    const ex = x + Math.cos(ang) * L, ey = y + Math.sin(ang) * L;
    const a = fibreAlpha * (0.4 + r() * 0.8);
    const steps = Math.ceil(L * 2);
    for (let s = 0; s <= steps; s++) {
      const t = s / steps, u = 1 - t;
      splat(u * u * x + 2 * u * t * mx + t * t * ex, u * u * y + 2 * u * t * my + t * t * ey, a * Math.sin(Math.PI * t) ** 0.5);
    }
  }
  const out = Buffer.alloc(N * N * 3);
  for (let i = 0; i < buf.length; i++) out[i] = Math.max(0, Math.min(255, Math.round(buf[i])));
  return out;
}

const tiles = {
  // 画廊墙、页面底：偏白的暖灰纸（纤维数按面积缩为 1/4）
  'grain-wall.webp': { base: [246, 243, 236], grain: 16, mottle: 2.2, fibres: 1300, fibreCol: [168, 152, 128], fibreAlpha: 0.04, seed: 7, maxBytes: 8 * 1024 },
  // 卡片、展签：棉浆纸本色，比墙暖一档
  'grain-paper.webp': { base: [239, 234, 222], grain: 20, mottle: 2.8, fibres: 1600, fibreCol: [150, 132, 106], fibreAlpha: 0.05, seed: 11, maxBytes: 12 * 1024 },
  // 黑场：墨色，纤维是亮的
  'grain-ink.webp': { base: [26, 25, 23], grain: 14, mottle: 1.6, fibres: 800, fibreCol: [92, 86, 76], fibreAlpha: 0.08, seed: 13, light: true, maxBytes: 6 * 1024 },
};

let lightModeBytes = 0;

for (const [name, opt] of Object.entries(tiles)) {
  const outPath = new URL(name, OUT).pathname;
  const raw = tile(opt);
  await sharp(raw, { raw: { width: N, height: N, channels: 3 } })
    .webp({ quality: WEBP_QUALITY, effort: WEBP_EFFORT })
    .toFile(outPath);

  const bytes = fs.statSync(outPath).size;
  if (name !== 'grain-ink.webp') lightModeBytes += bytes;

  const { data, info } = await sharp(outPath).raw().toBuffer({ resolveWithObject: true });
  assert.equal(info.width, N, `${name}: expected width ${N}, got ${info.width}`);
  assert.equal(info.height, N, `${name}: expected height ${N}, got ${info.height}`);
  assert.ok(bytes <= opt.maxBytes, `${name}: ${bytes} B exceeds byte budget ${opt.maxBytes} B`);

  const pixels = info.width * info.height;
  const ch = info.channels;
  const Ls = new Float64Array(pixels);
  let sumL = 0;
  for (let i = 0; i < pixels; i++) {
    Ls[i] = rgbToL(data[i * ch], data[i * ch + 1], data[i * ch + 2]);
    sumL += Ls[i];
  }
  const meanL = sumL / pixels;
  const baseL = rgbToL(...opt.base);
  const meanShift = Math.abs(meanL - baseL);
  const devs = Array.from(Ls, (L) => Math.abs(L - meanL)).sort((a, b) => a - b);
  const p999Dev = devs[Math.floor(pixels * 0.999)];

  assert.ok(meanShift <= MAX_CIE_L_DEVIATION, `${name}: mean CIE L* shift ${meanShift.toFixed(2)} exceeds ${MAX_CIE_L_DEVIATION}`);
  assert.ok(p999Dev <= MAX_CIE_L_DEVIATION, `${name}: p99.9 CIE L* deviation ${p999Dev.toFixed(2)} exceeds ${MAX_CIE_L_DEVIATION}`);

  const rgbaMiB = (info.width * info.height * 4) / (1024 * 1024);
  console.log(
    `${name}: ${bytes} B (${(bytes / 1024).toFixed(2)} KiB), ${info.width}x${info.height} (${rgbaMiB.toFixed(2)} MiB RGBA), ΔL* mean=${meanShift.toFixed(2)}, p99.9=${p999Dev.toFixed(2)}`,
  );
}

assert.ok(
  lightModeBytes <= MAX_LIGHT_MODE_BYTES,
  `Combined light-mode grain bytes ${lightModeBytes} B exceeds budget ${MAX_LIGHT_MODE_BYTES} B`,
);
console.log(`Light-mode total: ${lightModeBytes} B (${(lightModeBytes / 1024).toFixed(2)} KiB)`);

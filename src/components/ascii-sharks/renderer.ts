/**
 * Draws the World as a grid of ASCII cells:
 *   1. a pure black cell grid
 *   2. a wake field that diffuses where things swim, lighting the dots cyan
 *   3. fish as minimal ASCII dashes, one per cell, glinting on hard turns
 *   4. sharks rasterised cell-by-cell with supersampled edges: grey blocks
 *      shaded by the light, dense glyphs, and shimmering accent colours
 */
import { clamp, hash3, smoothstep } from "./math";
import { SHARK_NODES, type Shark, type SharkKind, type World } from "./world";

const ALPHA_LEVELS = 6;
const FISH_ALPHAS = [0.28, 0.42, 0.58, 0.74, 0.9];

// Dot colour classes: blue, green, red, pale; the last entry is the cyan wake.
const DOT_RGB: [number, number, number][] = [
  [48, 52, 235],
  [52, 205, 60],
  [228, 50, 44],
  [190, 212, 255],
  [110, 230, 255],
];
const DOT_BASE_ALPHA = [1, 1, 1, 1, 1];
const WAKE = DOT_RGB.length - 1;

const ACCENTS = ["#e0892c", "#e03a32", "#b44ae0", "#33c8cc", "#3cb54a", "#3150e8", "#d9c14a"];

/**
 * "light" is the white-ground version from the author's demo video: every grey
 * is flipped (the lit back becomes the darkest block, glyphs turn pale on it),
 * the accents keep their colour, and the wake goes from cyan to a slate
 * grey-green. Measured
 * off the video's frames: ground #fefefe, grid ≈ 7% black, blocks #20211c
 * through #9a9a99, wake dots #bac5bd through #6d6f6d.
 */
export type OceanTheme = "dark" | "light";

const LIGHT_WAKE: [number, number, number] = [64, 84, 78];
const LIGHT_FISH = "32,40,38";

const LIGHT_TONE_0 = Array.from({ length: 256 }, (_, v) => `rgb(${v},${v},${v})`);
const LIGHT_TONE_4 = Array.from({ length: 256 }, (_, v) => `rgb(${v},${v},${Math.max(0, v - 4)})`);
const LIGHT_TONE_6 = Array.from({ length: 256 }, (_, v) => `rgb(${v},${v},${Math.max(0, v - 6)})`);
const DARK_TONE_CACHE = new Map<number, string>();

/** A grey level from the dark palette, tinted per species, in the given theme. */
function tone(light: boolean, level: number, tr: number, tg: number, tb: number, lift = 0) {
  if (!light) {
    const r = Math.min(255, Math.round(level * tr));
    const g = Math.min(255, Math.round(level * tg));
    const b = Math.min(255, Math.round(level * tb + lift));
    const key = (r << 16) | (g << 8) | b;
    let cached = DARK_TONE_CACHE.get(key);
    if (cached === undefined) {
      cached = `rgb(${r},${g},${b})`;
      DARK_TONE_CACHE.set(key, cached);
    }
    return cached;
  }
  // The video's blocks are plain greys (#6c6d69 where this gives #696965), so
  // only the brightness flips; the blue lift becomes a faint warmth.
  const v = Math.max(0, Math.min(255, Math.round(255 - level)));
  if (lift === 4) return LIGHT_TONE_4[v];
  if (lift === 6) return LIGHT_TONE_6[v];
  if (lift === 0) return LIGHT_TONE_0[v];
  return `rgb(${v},${v},${Math.max(0, v - lift)})`;
}

// Sparse glyphs on bright skin, dense glyphs in shadow, so the texture
// reinforces the shading instead of fighting it.
const SKIN_RAMP = ":;t%SX8#@";
const FIN_GLYPHS = "%;tS:";
const RIDGE_GLYPHS = "@8%";
const EDGE_HEAVY = ":;";
const EDGE_LIGHT = ".',`";


const FLAG_BODY = 1;
const FLAG_EDGE = 2;
const FLAG_FIN = 3;
const FLAG_RIDGE = 4;
const FLAG_EYE = 5;
/** Dark skin markings: tiger bars, zebra-shark spots. */
const FLAG_MARK = 6;
const MARK_GLYPHS = "#%@";

// Sub-cell sample offsets for anti-aliased silhouettes.
const SUBSAMPLES = [0.25, 0.3, 0.75, 0.3, 0.25, 0.72, 0.75, 0.72];

/** Classic top-down half-width at s ∈ [0, 1] (snout → tail), as a fraction of length. */
function classicHalfWidth(s: number) {
  if (s < 0.13) return 0.09 * Math.pow(Math.sin(((s / 0.13) * Math.PI) / 2), 0.95);
  if (s < 0.3) return 0.09 + 0.016 * smoothstep(0.13, 0.3, s);
  if (s < 0.84) return 0.019 + 0.087 * Math.pow(1 - (s - 0.3) / 0.54, 1.25);
  const k = (s - 0.84) / 0.16;
  return 0.019 * (1 - k) + 0.012 * Math.sin(k * Math.PI);
}

/** Body outline and fin layout per species. All values are fractions of length. */
interface SharkShape {
  halfWidth: (s: number) => number;
  /** Pectoral fin: leading root, trailing root, tip position along the body, and reach. */
  pectoral: [number, number, number, number];
  /** Notched (falcate) trailing edge on the pectorals. */
  falcate: boolean;
  /** Pelvic fins: leading root, trailing root, tip, reach. */
  pelvic: [number, number, number, number];
  /** Forked caudal fin reach, or 0 when the tail is a ribbon (zebra shark). */
  caudal: number;
  dorsal: [number, number];
  secondDorsal: [number, number];
  eye: [number, number] | null;
  gills: [number, number];
  /** Skin colour multipliers (r, g, b). */
  tint: [number, number, number];
}

const SHAPES: Record<SharkKind, SharkShape> = {
  classic: {
    halfWidth: classicHalfWidth,
    pectoral: [0.15, 0.43, 0.55, 0.26],
    falcate: true,
    pelvic: [0.57, 0.65, 0.69, 0.085],
    caudal: 0.085,
    dorsal: [0.33, 0.47],
    secondDorsal: [0.71, 0.76],
    eye: [0.1, 0.14],
    gills: [0.19, 0.29],
    tint: [0.92, 0.97, 1.05],
  },
  // Blunt, square snout on a heavy body; barred back. Warm grey-brown.
  tiger: {
    halfWidth: (s) => {
      if (s < 0.13) return 0.1 * Math.pow(Math.sin(((s / 0.13) * Math.PI) / 2), 0.45);
      if (s < 0.3) return 0.1 + 0.014 * smoothstep(0.13, 0.3, s);
      if (s < 0.84) return 0.019 + 0.095 * Math.pow(1 - (s - 0.3) / 0.54, 1.2);
      const k = (s - 0.84) / 0.16;
      return 0.019 * (1 - k) + 0.012 * Math.sin(k * Math.PI);
    },
    pectoral: [0.15, 0.42, 0.53, 0.25],
    falcate: true,
    pelvic: [0.57, 0.65, 0.69, 0.085],
    caudal: 0.095,
    dorsal: [0.33, 0.46],
    secondDorsal: [0.71, 0.75],
    eye: [0.08, 0.12],
    gills: [0.19, 0.28],
    tint: [1.02, 0.95, 0.84],
  },
  // Short rounded head, body done by half-length, then a long ribbon of a
  // tail fin. Broad rounded pectorals, spotted sandy skin.
  zebra: {
    halfWidth: (s) => {
      if (s < 0.1) return 0.075 * Math.pow(Math.sin(((s / 0.1) * Math.PI) / 2), 0.7);
      if (s < 0.28) return 0.075 + 0.025 * smoothstep(0.1, 0.28, s);
      if (s < 0.55) return 0.022 + 0.078 * Math.pow(1 - (s - 0.28) / 0.27, 1.1);
      const k = (s - 0.55) / 0.45;
      return 0.022 * (1 - k * k) + 0.012 * Math.sin(k * Math.PI);
    },
    pectoral: [0.12, 0.3, 0.36, 0.19],
    falcate: false,
    pelvic: [0.42, 0.48, 0.51, 0.065],
    caudal: 0,
    dorsal: [0.36, 0.44],
    secondDorsal: [0.49, 0.53],
    eye: [0.06, 0.09],
    gills: [0.13, 0.2],
    tint: [1.08, 0.97, 0.74],
  },
  // Shortfin mako: a long conical snout, a torpedo body that narrows hard to the tail stalk,
  // and a tall crescent tail. Metallic indigo back.
  mako: {
    halfWidth: (s) => {
      if (s < 0.17) return 0.088 * Math.pow(Math.sin(((s / 0.17) * Math.PI) / 2), 1.5);
      if (s < 0.32) return 0.088 + 0.012 * smoothstep(0.17, 0.32, s);
      if (s < 0.86) return 0.014 + 0.086 * Math.pow(1 - (s - 0.32) / 0.54, 1.45);
      const k = (s - 0.86) / 0.14;
      return 0.014 * (1 - k) + 0.01 * Math.sin(k * Math.PI);
    },
    pectoral: [0.18, 0.4, 0.5, 0.21],
    falcate: true,
    pelvic: [0.58, 0.64, 0.68, 0.06],
    caudal: 0.13,
    dorsal: [0.34, 0.45],
    secondDorsal: [0.76, 0.79],
    eye: [0.11, 0.15],
    gills: [0.2, 0.3],
    tint: [0.78, 0.9, 1.2],
  },
  // Thresher: a compact body over the front half, then the upper tail lobe as a long whip
  // that's as long as the shark itself. Big eyes, long sickle pectorals, bronze-violet skin.
  thresher: {
    halfWidth: (s) => {
      if (s < 0.08) return 0.07 * Math.pow(Math.sin(((s / 0.08) * Math.PI) / 2), 0.75);
      if (s < 0.2) return 0.07 + 0.02 * smoothstep(0.08, 0.2, s);
      if (s < 0.48) return 0.012 + 0.078 * Math.pow(1 - (s - 0.2) / 0.28, 1.3);
      // The whip: thin, with a slight sickle swell before it tapers out.
      const k = (s - 0.48) / 0.52;
      return 0.012 * (1 - k) + 0.006 * Math.sin(k * Math.PI * 0.9) + 0.002;
    },
    pectoral: [0.12, 0.27, 0.36, 0.2],
    falcate: true,
    pelvic: [0.37, 0.41, 0.44, 0.045],
    caudal: 0,
    dorsal: [0.24, 0.32],
    secondDorsal: [0.45, 0.47],
    eye: [0.05, 0.1],
    gills: [0.11, 0.18],
    tint: [1.0, 0.9, 1.08],
  },
  // Nurse shark: a blunt, broad head, a heavy flattened body with both dorsals set far back,
  // rounded paddle pectorals, and a long low tail with no lower lobe. Tawny brown.
  nurse: {
    halfWidth: (s) => {
      if (s < 0.08) return 0.085 * Math.pow(Math.sin(((s / 0.08) * Math.PI) / 2), 0.4);
      if (s < 0.3) return 0.085 + 0.02 * smoothstep(0.08, 0.3, s);
      if (s < 0.72) return 0.022 + 0.083 * Math.pow(1 - (s - 0.3) / 0.42, 1.1);
      const k = (s - 0.72) / 0.28;
      return 0.022 * (1 - k * k) + 0.014 * Math.sin(k * Math.PI);
    },
    pectoral: [0.16, 0.34, 0.4, 0.17],
    falcate: false,
    pelvic: [0.45, 0.52, 0.55, 0.075],
    caudal: 0,
    dorsal: [0.5, 0.58],
    secondDorsal: [0.63, 0.69],
    eye: [0.05, 0.075],
    gills: [0.14, 0.22],
    tint: [1.1, 0.96, 0.76],
  },
};

const KINDS = Object.keys(SHAPES) as SharkKind[];
const KIND_INDEX: Record<SharkKind, number> = Object.fromEntries(
  KINDS.map((k, idx) => [k, idx]),
) as Record<SharkKind, number>;
const KIND_TINTS: [number, number, number][] = KINDS.map((k) => SHAPES[k].tint);
const HALF_WIDTH_LUT_SIZE = 256;
const HALF_WIDTH_LUTS: Float32Array[] = KINDS.map((k) => {
  const lut = new Float32Array(HALF_WIDTH_LUT_SIZE + 1);
  const fn = SHAPES[k].halfWidth;
  for (let i = 0; i <= HALF_WIDTH_LUT_SIZE; i++) lut[i] = fn(i / HALF_WIDTH_LUT_SIZE);
  return lut;
});
const ASCII_CHARS = Array.from({ length: 128 }, (_, i) => String.fromCharCode(i));
const SHARK_SEGS = SHARK_NODES - 1;
const TILE_CELLS_X = 8;
const TILE_CELLS_Y = 6;

function inTriangle(
  px: number, py: number,
  ax: number, ay: number, bx: number, by: number, cx: number, cy: number,
) {
  const d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
  const d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
  const d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
  const neg = d1 < 0 || d2 < 0 || d3 < 0;
  const pos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(neg && pos);
}

/** Visible dark-grey cell grid, snapped to device pixels. Shared with the sidebar backdrop. */
export function paintGrid(
  g: CanvasRenderingContext2D, W: number, H: number, cw: number, ch: number, dpr: number,
  stroke = "rgba(255,255,255,0.055)",
) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.strokeStyle = stroke;
  g.lineWidth = 1;
  g.beginPath();
  for (let c = 0; c <= Math.ceil(W / cw); c++) {
    const x = Math.round(c * cw * dpr) + 0.5;
    g.moveTo(x, 0);
    g.lineTo(x, H * dpr);
  }
  for (let r = 0; r <= Math.ceil(H / ch); r++) {
    const y = Math.round(r * ch * dpr) + 0.5;
    g.moveTo(0, y);
    g.lineTo(W * dpr, y);
  }
  g.stroke();
}

export class AsciiRenderer {
  private ctx: CanvasRenderingContext2D;
  private bg: HTMLCanvasElement;
  private dpr = 1;
  private width = 0;
  private height = 0;
  private cw = 12;
  private ch = 18;
  private cols = 0;
  private rows = 0;
  private fontFamily = "ui-monospace, Menlo, monospace";

  private dotKind = new Uint8Array(0); // 0 none, 1 blue, 2 green, 3 red, 4 pale
  private dotPhase = new Float32Array(0);
  private dotFreq = new Float32Array(0);
  private energy = new Float32Array(0);
  private energyTmp = new Float32Array(0);
  private heat = new Float32Array(0);
  private bucketOf = new Uint8Array(0);
  private bucketOrder = new Int32Array(0);
  private bucketCounts = new Int32Array(DOT_RGB.length * ALPHA_LEVELS + 1);
  private dotStyles: string[] = [];

  private sharkFlag = new Uint8Array(0);
  private sharkShade = new Float32Array(0);
  private sharkKey = new Uint32Array(0);
  private sharkDepth = new Float32Array(0);
  private sharkKind = new Uint8Array(0);
  /** Cells darkened by a shark's shadow on the seabed. */
  private sharkShadow = new Uint8Array(0);
  private spine = new Float32Array(SHARK_NODES * 2);
  private arc = new Float32Array(SHARK_NODES);
  private segAx = new Float32Array(SHARK_SEGS);
  private segAy = new Float32Array(SHARK_SEGS);
  private segSx = new Float32Array(SHARK_SEGS);
  private segSy = new Float32Array(SHARK_SEGS);
  private segInvLen2 = new Float32Array(SHARK_SEGS);
  private segLen = new Float32Array(SHARK_SEGS);
  private segNx = new Float32Array(SHARK_SEGS);
  private segNy = new Float32Array(SHARK_SEGS);
  private segMinX = new Float32Array(SHARK_SEGS);
  private segMaxX = new Float32Array(SHARK_SEGS);
  private segMinY = new Float32Array(SHARK_SEGS);
  private segMaxY = new Float32Array(SHARK_SEGS);
  private segPadMinX = new Float32Array(SHARK_SEGS);
  private segPadMaxX = new Float32Array(SHARK_SEGS);
  private segPadMinY = new Float32Array(SHARK_SEGS);
  private segPadMaxY = new Float32Array(SHARK_SEGS);
  private arcTotal = 1;
  private shape = SHAPES.classic;
  private sharkId = 0;
  private finTipLeft = 0;
  private finTipRight = 0;
  // Scratch outputs of sampleShark(), to avoid allocating per sample.
  private hitFlag = 0;
  private hitShade = 0;
  private hitS = 0;
  private hitV = 0;
  private hitDist = 0;
  private hitWidth = 0;
  // Reusable style-grouped buckets for two-pass drawSharks().
  private sharkGlyph = new Uint8Array(0);
  private rectBuckets = new Map<string, number[]>();
  private activeRectStyles: string[] = [];
  private activeRectBuckets: number[][] = [];
  private glyphBuckets = new Map<string, number[]>();
  private activeGlyphStyles: string[] = [];
  private activeGlyphBuckets: number[][] = [];
  private fontApplied = "";
  private hitSeg = 0;
  // Coarse dirty-tile tracking so only tiles modified on the previous frame are restored from bg.
  private tileCols = 0;
  private tileRows = 0;
  private dirtyTilePrev = new Uint8Array(0);
  private dirtyTileCurr = new Uint8Array(0);
  private bgPainted = false;

  /** Cells holding a fish this frame (frame stamp); dots skip them. */
  private fishStamp = new Uint32Array(0);
  private frameId = 0;
  /** Fish cells bucketed by brightness, so each bucket is one fillStyle. */
  private fishBuckets: number[][] = FISH_ALPHAS.map(() => []);
  private fishStyles: string[];
  private light: boolean;

  /** `ground` is the paper behind everything: black for the dark theme, the page colour for light. */
  constructor(
    private canvas: HTMLCanvasElement,
    theme: OceanTheme = "dark",
    private ground = theme === "light" ? "#fefefe" : "#000",
  ) {
    this.light = theme === "light";
    this.fishStyles = FISH_ALPHAS.map((a) => `rgba(${this.light ? LIGHT_FISH : "230,238,255"},${a})`);
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("2D canvas unavailable");
    this.ctx = ctx;
    this.bg = document.createElement("canvas");

    for (let c = 0; c < DOT_RGB.length; c++) {
      const [r, g, b] = this.light && c === WAKE ? LIGHT_WAKE : DOT_RGB[c];
      for (let l = 0; l < ALPHA_LEVELS; l++) {
        const a = (DOT_BASE_ALPHA[c] * (l + 1)) / ALPHA_LEVELS;
        this.dotStyles.push(`rgba(${r},${g},${b},${a.toFixed(3)})`);
      }
    }
  }

  get cellWidth() {
    return this.cw;
  }

  get cellHeight() {
    return this.ch;
  }

  setFontFamily(family: string) {
    if (family) this.fontFamily = family;
  }

  resize(width: number, height: number, dpr: number) {
    this.width = width;
    this.height = height;
    this.dpr = dpr;
    this.cw = clamp(Math.round(width / 124), 8, 13);
    this.ch = Math.round(this.cw * 1.45);
    this.cols = Math.ceil(width / this.cw);
    this.rows = Math.ceil(height / this.ch);

    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.bg.width = this.canvas.width;
    this.bg.height = this.canvas.height;

    const n = this.cols * this.rows;
    this.dotKind = new Uint8Array(n);
    this.dotPhase = new Float32Array(n);
    this.dotFreq = new Float32Array(n);
    this.energy = new Float32Array(n);
    this.energyTmp = new Float32Array(n);
    this.heat = new Float32Array(n);
    this.bucketOf = new Uint8Array(n);
    this.bucketOrder = new Int32Array(n);
    this.sharkFlag = new Uint8Array(n);
    this.sharkShade = new Float32Array(n);
    this.sharkKey = new Uint32Array(n);
    this.sharkDepth = new Float32Array(n);
    this.sharkKind = new Uint8Array(n);
    this.sharkShadow = new Uint8Array(n);
    this.sharkGlyph = new Uint8Array(n);
    this.fontApplied = "";
    this.tileCols = Math.ceil(this.cols / TILE_CELLS_X);
    this.tileRows = Math.ceil(this.rows / TILE_CELLS_Y);
    const numTiles = this.tileCols * this.tileRows;
    this.dirtyTilePrev = new Uint8Array(numTiles);
    this.dirtyTileCurr = new Uint8Array(numTiles);
    this.bgPainted = false;
    this.fishStamp = new Uint32Array(n);

    for (let i = 0; i < n; i++) {
      const col = i % this.cols;
      const row = (i / this.cols) | 0;
      // No ambient dots: the grid stays black. Only the cyan wake lights cells.
      this.dotKind[i] = 0;
      this.dotPhase[i] = hash3(col, row, 23) * Math.PI * 2;
      this.dotFreq[i] = 0.3 + hash3(col, row, 37) * 1.1;
    }
    this.paintBackground();
  }

  private paintBackground() {
    const g = this.bg.getContext("2d");
    if (!g) return;
    const { width: W, height: H, dpr, cw, ch } = this;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = this.ground;
    g.fillRect(0, 0, W, H);
    paintGrid(g, W, H, cw, ch, dpr, this.light ? "rgba(0,0,0,0.07)" : undefined);
  }

  render(world: World, dt: number) {
    const { ctx, dpr, cols, cw, ch } = this;
    if (cols === 0) return;
    const t = world.time;

    this.consumeEvents(world);
    this.rasterizeSharks(world.sharks, t);
    this.depositWake(world);
    this.diffuse(dt);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (!this.bgPainted) {
      ctx.drawImage(this.bg, 0, 0);
      this.bgPainted = true;
    } else {
      const { dirtyTilePrev, bg, tileCols, tileRows } = this;
      const bgW = bg.width;
      const bgH = bg.height;
      const tileW = TILE_CELLS_X * cw * dpr;
      const tileH = TILE_CELLS_Y * ch * dpr;
      const pad = Math.ceil(dpr * 2);
      for (let tr = 0; tr < tileRows; tr++) {
        const rowOff = tr * tileCols;
        let tc = 0;
        while (tc < tileCols) {
          if (!dirtyTilePrev[rowOff + tc]) {
            tc++;
            continue;
          }
          const tcStart = tc;
          while (tc < tileCols && dirtyTilePrev[rowOff + tc]) {
            dirtyTilePrev[rowOff + tc] = 0;
            tc++;
          }
          const sx = Math.max(0, Math.floor(tcStart * tileW) - pad);
          const sy = Math.max(0, Math.floor(tr * tileH) - pad);
          const ex = Math.min(bgW, Math.ceil(tc * tileW) + pad);
          const ey = Math.min(bgH, Math.ceil((tr + 1) * tileH) + pad);
          ctx.drawImage(bg, sx, sy, ex - sx, ey - sy, sx, sy, ex - sx, ey - sy);
        }
      }
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    this.markFish(world);
    this.drawDots(t);

    const font = `600 ${Math.round(ch * 0.74)}px ${this.fontFamily}`;
    if (this.fontApplied !== font) {
      ctx.font = font;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      this.fontApplied = font;
    }

    this.drawHeat();
    this.drawFish();
    this.drawSharks(t);

    const tmpTiles = this.dirtyTilePrev;
    this.dirtyTilePrev = this.dirtyTileCurr;
    this.dirtyTileCurr = tmpTiles;
  }

  // ── simulation → field ──────────────────────────────────────────────

  private cellIndex(x: number, y: number) {
    const c = Math.floor(x / this.cw);
    const r = Math.floor(y / this.ch);
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return -1;
    return r * this.cols + c;
  }

  private stamp(field: Float32Array, x: number, y: number, radius: number, amount: number) {
    const c0 = Math.floor(x / this.cw);
    const r0 = Math.floor(y / this.ch);
    for (let r = r0 - radius; r <= r0 + radius; r++) {
      for (let c = c0 - radius; c <= c0 + radius; c++) {
        if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) continue;
        const d = Math.hypot(c - c0, (r - r0) * 1.4);
        if (d > radius + 0.5) continue;
        const i = r * this.cols + c;
        field[i] = Math.min(1.6, field[i] + amount * (1 - d / (radius + 1)));
      }
    }
  }

  private consumeEvents(world: World) {
    for (const e of world.events) {
      if (e.kind === "eat") {
        this.stamp(this.heat, e.x, e.y, 2, 1);
        this.stamp(this.energy, e.x, e.y, 3, 0.9);
      } else {
        this.stamp(this.energy, e.x, e.y, 6, 1.4);
      }
    }
    world.events.length = 0;
  }

  private depositWake(world: World) {
    const { energy } = this;
    for (const f of world.fish) {
      if (!f.alive) continue;
      const i = this.cellIndex(f.x, f.y);
      if (i >= 0) energy[i] = Math.min(1.6, energy[i] + 0.012 + f.alarm * 0.03);
    }
    for (const sh of world.sharks) {
      // The tail sweeps the most water.
      for (let k = SHARK_NODES - 6; k < SHARK_NODES; k++) {
        const i = this.cellIndex(sh.nodes[k * 2], sh.nodes[k * 2 + 1]);
        if (i >= 0) energy[i] = Math.min(1.6, energy[i] + 0.05 + sh.speed * 0.0012);
      }
    }
    if (world.pointer.active) {
      this.stamp(energy, world.pointer.x, world.pointer.y, 1, 0.08);
    }
  }

  /** Blur + decay so wakes spread out like ripples and fade. */
  private diffuse(dt: number) {
    const { cols, rows, energy, energyTmp: tmp, heat } = this;
    const decay = Math.exp(-dt * 1.5);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        const l = c > 0 ? energy[i - 1] : energy[i];
        const rt = c < cols - 1 ? energy[i + 1] : energy[i];
        const u = r > 0 ? energy[i - cols] : energy[i];
        const d = r < rows - 1 ? energy[i + cols] : energy[i];
        tmp[i] = (energy[i] * 4 + l + rt + u + d) * 0.125 * decay;
      }
    }
    this.energy = tmp;
    this.energyTmp = energy;
    const heatDecay = Math.exp(-dt * 2.2);
    for (let i = 0; i < heat.length; i++) heat[i] *= heatDecay;
  }

  // ── sharks ──────────────────────────────────────────────────────────

  /**
   * Classify one point against the current shark (spine/arc already built).
   * Body coordinates: s along the spine (0 snout → 1 tail), v across it.
   * Writes hit* fields and returns whether the point is on the shark.
   */
  private sampleShark(px: number, py: number, L: number, maxDist2 = Infinity, hintK = 0) {
    const {
      arc, segAx, segAy, segSx, segSy, segInvLen2, segLen, segNx, segNy,
      segMinX, segMaxX, segMinY, segMaxY,
    } = this;
    let best = maxDist2;
    let bestK = -1;
    let bestU = 0;

    // Warm-start with the hint segment so the AABB rejection prunes distant segments immediately.
    if (hintK >= 0 && hintK < SHARK_SEGS) {
      const ax = segAx[hintK];
      const ay = segAy[hintK];
      const sx = segSx[hintK];
      const sy = segSy[hintK];
      let u = ((px - ax) * sx + (py - ay) * sy) * segInvLen2[hintK];
      if (u < 0) u = 0;
      else if (u > 1) u = 1;
      const ex = px - (ax + sx * u);
      const ey = py - (ay + sy * u);
      const d2 = ex * ex + ey * ey;
      if (d2 < best) {
        best = d2;
        bestK = hintK;
        bestU = u;
      }
    }

    for (let k = 0; k < SHARK_SEGS; k++) {
      if (k === hintK) continue;
      const dxBox = px < segMinX[k] ? segMinX[k] - px : px > segMaxX[k] ? px - segMaxX[k] : 0;
      const dyBox = py < segMinY[k] ? segMinY[k] - py : py > segMaxY[k] ? py - segMaxY[k] : 0;
      if (dxBox * dxBox + dyBox * dyBox >= best) continue;

      const ax = segAx[k];
      const ay = segAy[k];
      const sx = segSx[k];
      const sy = segSy[k];
      let u = ((px - ax) * sx + (py - ay) * sy) * segInvLen2[k];
      if (u < 0) u = 0;
      else if (u > 1) u = 1;
      const ex = px - (ax + sx * u);
      const ey = py - (ay + sy * u);
      const d2 = ex * ex + ey * ey;
      if (d2 < best || (d2 === best && k < bestK)) {
        best = d2;
        bestK = k;
        bestU = u;
      }
    }

    if (bestK < 0) {
      this.hitDist = Infinity;
      return false;
    }

    const a = Math.sqrt(best);
    const s = (arc[bestK] + bestU * segLen[bestK]) / this.arcTotal;
    const bestSign =
      segSx[bestK] * (py - segAy[bestK]) - segSy[bestK] * (px - segAx[bestK]) >= 0 ? 1 : -1;
    const u = s * L;
    const shape = this.shape;
    this.hitDist = a;
    this.hitS = s;
    this.hitV = a * bestSign;
    this.hitSeg = bestK;

    // Max body halfWidth across all species is < 0.12 * L; skip halfWidth() when clearly outside body.
    if (a <= L * 0.12) {
      const w = shape.halfWidth(s) * L;
      this.hitWidth = w;
      if (a <= w) {
        const bestNx = segNx[bestK] * bestSign;
        const bestNy = segNy[bestK] * bestSign;
        const across = a / (w || 1);
        // Rounded back lit from the top-left; flanks fall off into shadow.
        const facing = (bestNx * -0.6 + bestNy * -0.8) * across;
        let shade = 0.58 - across * across * 0.42 + facing * 0.26;
        let flag = FLAG_BODY;
        if (s > shape.dorsal[0] && s < shape.dorsal[1] && across < 0.3) {
          // First dorsal fin, catching the light.
          flag = FLAG_RIDGE;
          shade = 1;
        } else if (s > shape.secondDorsal[0] && s < shape.secondDorsal[1] && across < 0.4) {
          shade = Math.max(shade, 0.82);
        } else if (shape.eye && s > shape.eye[0] && s < shape.eye[1] && across > 0.6) {
          flag = FLAG_EYE;
          shade = 0;
        } else if (s > shape.gills[0] && s < shape.gills[1] && across > 0.58) {
          // Five gill slits.
          if (Math.floor(((s - shape.gills[0]) / (shape.gills[1] - shape.gills[0])) * 5) % 2 === 0) shade *= 0.45;
        } else if (s < 0.05) {
          // Pale snout tip.
          shade = Math.max(shade, 0.7);
        } else if (shape === SHAPES.zebra && s > 0.08 && s < 0.55 && (across < 0.1 || Math.abs(across - 0.6) < 0.08)) {
          // Zebra sharks carry pale ridges down the back.
          shade = Math.max(shade, 0.8);
        } else if (this.marked(s, a * bestSign, L, across)) {
          flag = FLAG_MARK;
        }
        this.hitFlag = flag;
        this.hitShade = shade;
        return true;
      }
    } else {
      this.hitWidth = 0;
    }

    const tip = bestSign > 0 ? this.finTipRight : this.finTipLeft;
    const [p0, p1, p2] = shape.pectoral;
    if (
      s >= p0 && s <= p2 && a <= tip &&
      inTriangle(u, a, L * p0, 0, L * p1, 0, L * p2, tip) &&
      // Falcate (sickle) fins get a concave trailing edge.
      !(shape.falcate && inTriangle(u, a, L * p1, 0, L * (p1 + (p2 - p1) * 0.33), tip * 0.55, L * p2, tip))
    ) {
      this.hitFlag = this.marked(s, a * bestSign, L, 0) ? FLAG_MARK : FLAG_FIN;
      this.hitShade = 0.38 + 0.22 * (1 - clamp(a / tip, 0, 1));
      return true;
    }
    const [v0, v1, v2, vr] = shape.pelvic;
    if (
      (s >= v0 && s <= v2 && a <= L * vr && inTriangle(u, a, L * v0, 0, L * v1, 0, L * v2, L * vr)) ||
      // Forked caudal fin.
      (shape.caudal > 0 && s >= 0.86 && a <= L * shape.caudal && inTriangle(u, a, L * 0.86, 0, L * 0.95, 0, L, L * shape.caudal))
    ) {
      this.hitFlag = FLAG_FIN;
      this.hitShade = 0.36;
      return true;
    }
    return false;
  }

  /** Whether a body point (s along, v across) falls on a dark marking. */
  private marked(s: number, v: number, L: number, across: number) {
    if (this.shape === SHAPES.tiger) {
      // Wavy vertical bars over the back half, fading out toward the head.
      if (s < 0.2 || s > 0.9 || across > 0.85) return false;
      const wobble = 0.35 * Math.sin((v / L) * 25 + s * 5);
      const bar = Math.sin(s * Math.PI * 2 * 9 + wobble);
      return bar > 0.65 - 0.5 * smoothstep(0.2, 0.42, s) + 0.4 * smoothstep(0.8, 0.9, s);
    }
    if (this.shape === SHAPES.zebra) {
      // Leopard spots on a jittered grid, so they ride along with the skin.
      if (s < 0.07) return false;
      const gu = (s * L) / (L * 0.06);
      const gv = v / (L * 0.045);
      const cu = Math.floor(gu);
      const cv = Math.floor(gv);
      const jx = hash3(cu, cv, this.sharkId) * 0.5 + 0.25;
      const jy = hash3(cu, cv, this.sharkId + 11) * 0.5 + 0.25;
      return (gu - cu - jx) ** 2 + (gv - cv - jy) ** 2 < 0.08;
    }
    return false;
  }

  /**
   * Build a smooth, undulating render spine from the sim spine, then
   * supersample every cell in the shark's bounding box against the shape.
   * Fully covered cells become solid skin; partial cells become edge glyphs.
   */
  private rasterizeSharks(sharks: Shark[], t: number) {
    const {
      sharkFlag, sharkShade, sharkKey, sharkDepth, sharkKind, sharkShadow,
      spine, arc, segAx, segAy, segSx, segSy, segInvLen2, segLen, segNx, segNy,
      segMinX, segMaxX, segMinY, segMaxY,
      segPadMinX, segPadMaxX, segPadMinY, segPadMaxY,
      cw, ch, cols, rows,
    } = this;
    sharkFlag.fill(0);
    sharkShadow.fill(0);

    const cellDiag = Math.hypot(cw, ch);
    // Max distance from cell center (0.5, 0.5) to any of the 4 SUBSAMPLES points, with safety margin.
    const subMargin = Math.hypot(0.25 * cw, 0.22 * ch) + 2;

    for (const sh of sharks) {
      const L = sh.length;
      const N = SHARK_NODES;
      const n = sh.nodes;
      const swim = clamp(sh.speed / 60, 0.4, 1.4);
      const shape = SHAPES[sh.kind];
      this.shape = shape;
      this.sharkId = sh.id;
      const kindIndex = KIND_INDEX[sh.kind];
      const hwLut = HALF_WIDTH_LUTS[kindIndex];

      // Travelling body wave, growing toward the tail.
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (let k = 0; k < N; k++) {
        const s = k / (N - 1);
        const a = Math.max(0, k - 1);
        const b = Math.min(N - 1, k + 1);
        let tx = n[a * 2] - n[b * 2];
        let ty = n[a * 2 + 1] - n[b * 2 + 1];
        const tl = Math.hypot(tx, ty) || 1;
        tx /= tl;
        ty /= tl;
        const amp = L * 0.05 * (0.1 + 0.9 * Math.pow(s, 1.8)) * swim;
        const off = amp * Math.sin(sh.phase - s * 5.2);
        const px = n[k * 2] - ty * off;
        const py = n[k * 2 + 1] + tx * off;
        spine[k * 2] = px;
        spine[k * 2 + 1] = py;
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
      }

      // Precompute per-segment deltas, lengths, normals, and AABBs once per shark.
      arc[0] = 0;
      for (let k = 0; k < SHARK_SEGS; k++) {
        const ax = spine[k * 2];
        const ay = spine[k * 2 + 1];
        const bx = spine[(k + 1) * 2];
        const by = spine[(k + 1) * 2 + 1];
        const sx = bx - ax;
        const sy = by - ay;
        const rawLen2 = sx * sx + sy * sy;
        const len2 = rawLen2 || 1;
        const len = Math.sqrt(len2);
        segAx[k] = ax;
        segAy[k] = ay;
        segSx[k] = sx;
        segSy[k] = sy;
        segInvLen2[k] = 1 / len2;
        segLen[k] = len;
        segNx[k] = -sy / len;
        segNy[k] = sx / len;
        segMinX[k] = ax < bx ? ax : bx;
        segMaxX[k] = ax > bx ? ax : bx;
        segMinY[k] = ay < by ? ay : by;
        segMaxY[k] = ay > by ? ay : by;
        arc[k + 1] = arc[k] + (rawLen2 > 0 ? len : 0);
      }
      this.arcTotal = arc[N - 1] || 1;

      // Bank into turns: the inside fin foreshortens, the outside one spreads.
      const bank = clamp(sh.turn * 0.45, -0.35, 0.35);
      const flex = 1 + 0.06 * Math.sin(sh.phase * 0.5);
      const reachFin = shape.pectoral[3];
      this.finTipRight = L * reachFin * flex * (1 - bank);
      this.finTipLeft = L * reachFin * flex * (1 + bank);

      const reach = L * 0.36;
      const c0 = Math.max(0, Math.floor((minX - reach) / cw));
      const c1 = Math.min(cols - 1, Math.floor((maxX + reach) / cw));
      const r0 = Math.max(0, Math.floor((minY - reach) / ch));
      const r1 = Math.min(rows - 1, Math.floor((maxY + reach) / ch));
      if (c0 > c1 || r0 > r1) continue;

      const ds = subMargin / this.arcTotal;
      const [p0, , p2] = shape.pectoral;
      const [v0, , v2, vr] = shape.pelvic;
      const maxFinTip = Math.max(this.finTipLeft, this.finTipRight);
      const pelvicReach = L * vr;
      const caudalReach = L * shape.caudal;
      const skipBeyond = Math.max(reach, maxFinTip) + cellDiag;
      const skipBeyond2 = skipBeyond * skipBeyond;
      const shadowDc = Math.round((L * 0.035) / cw) + 1;
      const shadowDr = Math.round((L * 0.02) / ch) + 1;
      const flickerTick = Math.floor(t * 6);

      // Compute padded AABBs per segment using tight triangular fin bounds so each row only scans near the shark.
      const invArcTotal = 1 / this.arcTotal;
      const invPecSpan = p2 > p0 ? 1 / (p2 - p0) : 0;
      const invPelSpan = v2 > v0 ? 1 / (v2 - v0) : 0;
      for (let k = 0; k < SHARK_SEGS; k++) {
        const s0 = arc[k] * invArcTotal;
        const s1 = arc[k + 1] * invArcTotal;
        const sm = (s0 + s1) * 0.5;
        let segReach =
          Math.max(
            hwLut[(clamp(s0, 0, 1) * HALF_WIDTH_LUT_SIZE) | 0],
            hwLut[(clamp(sm, 0, 1) * HALF_WIDTH_LUT_SIZE) | 0],
            hwLut[(clamp(s1, 0, 1) * HALF_WIDTH_LUT_SIZE) | 0],
          ) * L;
        if (s1 >= p0 - ds && s0 <= p2 + ds) {
          const pecH = maxFinTip * clamp((s1 + ds - p0) * invPecSpan, 0, 1);
          if (pecH > segReach) segReach = pecH;
        }
        if (s1 >= v0 - ds && s0 <= v2 + ds) {
          const pelH = pelvicReach * clamp((s1 + ds - v0) * invPelSpan, 0, 1);
          if (pelH > segReach) segReach = pelH;
        }
        if (caudalReach > 0 && s1 >= 0.86 - ds) {
          const cauH = caudalReach * clamp((s1 + ds - 0.86) / 0.14, 0, 1);
          if (cauH > segReach) segReach = cauH;
        }
        const pad = segReach + subMargin;
        segPadMinX[k] = segMinX[k] - pad;
        segPadMaxX[k] = segMaxX[k] + pad;
        segPadMinY[k] = segMinY[k] - pad;
        segPadMaxY[k] = segMaxY[k] + pad;
      }

      for (let r = r0; r <= r1; r++) {
        const y = r * ch;
        const cy = y + ch * 0.5;
        let rowMinX = Infinity;
        let rowMaxX = -Infinity;
        let rowHint = 0;
        for (let k = 0; k < SHARK_SEGS; k++) {
          if (cy >= segPadMinY[k] && cy <= segPadMaxY[k]) {
            if (segPadMinX[k] < rowMinX) {
              rowMinX = segPadMinX[k];
              rowHint = k;
            }
            if (segPadMaxX[k] > rowMaxX) rowMaxX = segPadMaxX[k];
          }
        }
        if (rowMinX > rowMaxX) continue;
        const rc0 = Math.max(c0, Math.floor(rowMinX / cw));
        const rc1 = Math.min(c1, Math.floor(rowMaxX / cw));

        let hintK = rowHint;
        for (let c = rc0; c <= rc1; c++) {
          const x = c * cw;
          const centerHit = this.sampleShark(x + cw / 2, cy, L, skipBeyond2, hintK);
          const a = this.hitDist;
          if (!centerHit && a > skipBeyond) continue;
          const segK = this.hitSeg;
          hintK = segK;
          const flag = this.hitFlag;
          const shade = this.hitShade;
          const s = this.hitS;
          const v = this.hitV;
          const w = this.hitWidth;

          let hits: number;
          if (!centerHit) {
            const idxLo = (clamp(s - ds, 0, 1) * HALF_WIDTH_LUT_SIZE) | 0;
            const idxHi = Math.min(HALF_WIDTH_LUT_SIZE, ((clamp(s + ds, 0, 1) * HALF_WIDTH_LUT_SIZE) | 0) + 1);
            const wLo = hwLut[idxLo] * L;
            const wHi = hwLut[idxHi] * L;
            let localReach = w > wLo ? (w > wHi ? w : wHi) : wLo > wHi ? wLo : wHi;
            if (s + ds >= p0 && s - ds <= p2) {
              const sideTip = v >= 0 ? this.finTipRight : this.finTipLeft;
              const pecH = sideTip * clamp((s + ds - p0) * invPecSpan, 0, 1);
              if (pecH > localReach) localReach = pecH;
            }
            if (s + ds >= v0 && s - ds <= v2) {
              const pelH = pelvicReach * clamp((s + ds - v0) * invPelSpan, 0, 1);
              if (pelH > localReach) localReach = pelH;
            }
            if (caudalReach > 0 && s + ds >= 0.86) {
              const cauH = caudalReach * clamp((s + ds - 0.86) / 0.14, 0, 1);
              if (cauH > localReach) localReach = cauH;
            }
            if (a > localReach + subMargin) continue;
            hits = 0;
            for (let k = 0; k < SUBSAMPLES.length; k += 2) {
              if (this.sampleShark(x + SUBSAMPLES[k] * cw, y + SUBSAMPLES[k + 1] * ch, L, skipBeyond2, segK)) hits++;
            }
            if (hits === 0) continue;
          } else {
            const idxLo = (clamp(s - ds, 0, 1) * HALF_WIDTH_LUT_SIZE) | 0;
            const idxHi = Math.min(HALF_WIDTH_LUT_SIZE, ((clamp(s + ds, 0, 1) * HALF_WIDTH_LUT_SIZE) | 0) + 1);
            const wLo = hwLut[idxLo] * L;
            const wHi = hwLut[idxHi] * L;
            const minBodyW = w < wLo ? (w < wHi ? w : wHi) : wLo < wHi ? wLo : wHi;
            if (a + subMargin < minBodyW) {
              hits = 5;
            } else {
              hits = 1;
              for (let k = 0; k < SUBSAMPLES.length; k += 2) {
                if (this.sampleShark(x + SUBSAMPLES[k] * cw, y + SUBSAMPLES[k + 1] * ch, L, skipBeyond2, segK)) {
                  hits++;
                  if (hits === 3) break;
                }
              }
            }
          }
          const coverage = hits / 5;

          const i = r * cols + c;
          // Body-anchored key so each glyph rides along with the skin.
          const key = (hash3(Math.round(s * 52), Math.round(v / (cw * 0.9)), sh.id) * 4294967295) >>> 0;
          sharkKey[i] = key;
          sharkDepth[i] = sh.depth;
          sharkKind[i] = kindIndex;

          if (centerHit && coverage >= 0.6) {
            sharkFlag[i] = flag;
            const flicker = (hash3(c, r, flickerTick) - 0.5) * 0.06;
            sharkShade[i] = clamp(shade + flicker, 0, 1);
            const sc = c + shadowDc;
            const sr = r + shadowDr;
            if (sc < cols && sr < rows) sharkShadow[sr * cols + sc] = 1;
          } else {
            sharkFlag[i] = FLAG_EDGE;
            sharkShade[i] = coverage;
          }
        }
      }
    }
  }

  private pushBucket(
    map: Map<string, number[]>,
    activeStyles: string[],
    activeBuckets: number[][],
    style: string,
    cellIndex: number,
  ) {
    let bucket = map.get(style);
    if (bucket === undefined) {
      bucket = [];
      map.set(style, bucket);
    }
    if (bucket.length === 0) {
      activeStyles.push(style);
      activeBuckets.push(bucket);
    }
    bucket.push(cellIndex);
  }

  private drawSharks(t: number) {
    const {
      ctx, cols, rows, cw, ch, light, dirtyTileCurr, tileCols,
      sharkFlag, sharkShade, sharkKey, sharkDepth, sharkKind, sharkGlyph,
      rectBuckets, activeRectStyles, activeRectBuckets,
      glyphBuckets, activeGlyphStyles, activeGlyphBuckets,
    } = this;

    for (let k = 0; k < activeRectBuckets.length; k++) activeRectBuckets[k].length = 0;
    activeRectBuckets.length = 0;
    activeRectStyles.length = 0;
    for (let k = 0; k < activeGlyphBuckets.length; k++) activeGlyphBuckets[k].length = 0;
    activeGlyphBuckets.length = 0;
    activeGlyphStyles.length = 0;

    const n = cols * rows;
    for (let i = 0; i < n; i++) {
      const flag = sharkFlag[i];
      if (!flag) continue;
      dirtyTileCurr[(((i / cols) | 0) / TILE_CELLS_Y | 0) * tileCols + (((i % cols) / TILE_CELLS_X) | 0)] = 1;
      const key = sharkKey[i];
      const shade = sharkShade[i];
      const dim = 0.7 + 0.3 * sharkDepth[i];
      const [tr, tg, tb] = KIND_TINTS[sharkKind[i]];

      // Colours re-roll on a staggered clock so the hide shimmers.
      const tick = Math.floor(t * 2.4 + (key % 997) / 97);
      const roll = hash3(key, tick, 7);

      if (flag === FLAG_EDGE) {
        // Soft, anti-aliased silhouette: no block, just a light glyph.
        const set = shade >= 0.5 ? EDGE_HEAVY : EDGE_LIGHT;
        const g = (70 + shade * 80) * dim;
        const color =
          roll < 0.07
            ? ACCENTS[key % ACCENTS.length]
            : tone(light, g, tr, tg, tb, 6);
        sharkGlyph[i] = set.charCodeAt((key >>> 8) % set.length);
        this.pushBucket(glyphBuckets, activeGlyphStyles, activeGlyphBuckets, color, i);
        continue;
      }

      let level: number;
      let glyphCode: number;
      if (flag === FLAG_RIDGE) {
        level = 226;
        glyphCode = RIDGE_GLYPHS.charCodeAt((key >>> 8) % RIDGE_GLYPHS.length);
      } else if (flag === FLAG_EYE) {
        level = 12;
        glyphCode = 111; // "o"
      } else if (flag === FLAG_MARK) {
        level = 24 + shade * 22;
        glyphCode = MARK_GLYPHS.charCodeAt((key >>> 8) % MARK_GLYPHS.length);
      } else if (flag === FLAG_FIN) {
        level = 40 + shade * 120;
        glyphCode = FIN_GLYPHS.charCodeAt((key >>> 8) % FIN_GLYPHS.length);
      } else {
        level = 46 + shade * 160;
        const jitter = ((key >>> 4) % 3) - 1;
        glyphCode = SKIN_RAMP.charCodeAt(clamp(Math.floor((1 - shade) * 8.99) + jitter, 0, SKIN_RAMP.length - 1));
      }
      level *= dim;
      // Tinted per species; the classic tint is a cool blue-grey, like a back seen through deep water.
      const rectColor = tone(light, level, tr, tg, tb, 4);
      this.pushBucket(rectBuckets, activeRectStyles, activeRectBuckets, rectColor, i);

      let color: string;
      if (flag === FLAG_EYE) color = light ? "#7d828c" : "#9aa0ad";
      else if (flag === FLAG_MARK) color = tone(light, 70, tr, tg, tb);
      else if (roll < 0.09) color = ACCENTS[key % ACCENTS.length];
      else if (roll < 0.13) color = light ? "#0e0f13" : "#ffffff";
      else if (light) color = shade > 0.55 ? "#f3f2ee" : "#e6e4de";
      else color = shade > 0.55 ? "#0e0f13" : "#1b1d24";
      sharkGlyph[i] = glyphCode;
      this.pushBucket(glyphBuckets, activeGlyphStyles, activeGlyphBuckets, color, i);
    }

    // Pass 1: solid background blocks grouped by fillStyle.
    const rw = cw - 1;
    const rh = ch - 1;
    for (let b = 0; b < activeRectStyles.length; b++) {
      ctx.fillStyle = activeRectStyles[b];
      const bucket = activeRectBuckets[b];
      for (let k = 0; k < bucket.length; k++) {
        const i = bucket[k];
        ctx.fillRect((i % cols) * cw + 1, ((i / cols) | 0) * ch + 1, rw, rh);
      }
    }

    // Pass 2: glyphs grouped by fillStyle.
    const halfW = cw / 2;
    const halfH = ch / 2 + 1;
    for (let b = 0; b < activeGlyphStyles.length; b++) {
      ctx.fillStyle = activeGlyphStyles[b];
      const bucket = activeGlyphBuckets[b];
      for (let k = 0; k < bucket.length; k++) {
        const i = bucket[k];
        ctx.fillText(ASCII_CHARS[sharkGlyph[i]], (i % cols) * cw + halfW, ((i / cols) | 0) * ch + halfH);
      }
    }
  }

  // ── fish, dots, heat ────────────────────────────────────────────────

  /**
   * Snap each fish to a cell and bucket it by brightness: far fish are dim,
   * near fish brighter, and turning or panicking fish glint. Nearer fish
   * claim a cell first when two land in the same one.
   */
  private markFish(world: World) {
    const { fishStamp, fishBuckets, sharkFlag } = this;
    const frame = ++this.frameId;
    for (const bucket of fishBuckets) bucket.length = 0;
    for (let pass = 0; pass < 2; pass++) {
      for (const f of world.fish) {
        if (!f.alive || (f.depth > 0.78 ? 0 : 1) !== pass) continue;
        const i = this.cellIndex(f.x, f.y);
        if (i < 0 || fishStamp[i] === frame || sharkFlag[i]) continue;
        fishStamp[i] = frame;
        const glint = clamp(Math.abs(f.turn) / 3.5, 0, 1);
        const v = 0.3 + (0.4 * (f.depth - 0.55)) / 0.45 + 0.3 * Math.max(glint, f.alarm);
        fishBuckets[clamp(Math.floor(v * FISH_ALPHAS.length), 0, FISH_ALPHAS.length - 1)].push(i);
      }
    }
  }

  private drawFish() {
    const { ctx, cw, ch, cols, fishBuckets, dirtyTileCurr, tileCols } = this;
    for (let b = 0; b < fishBuckets.length; b++) {
      const bucket = fishBuckets[b];
      if (!bucket.length) continue;
      ctx.fillStyle = this.fishStyles[b];
      for (const i of bucket) {
        const col = i % cols;
        const row = (i / cols) | 0;
        dirtyTileCurr[((row / TILE_CELLS_Y) | 0) * tileCols + ((col / TILE_CELLS_X) | 0)] = 1;
        ctx.fillText("-", col * cw + cw / 2, row * ch + ch / 2 + 1);
      }
    }
  }

  private drawHeat() {
    const { ctx, heat, cols, cw, ch, dirtyTileCurr, tileCols } = this;
    for (let i = 0; i < heat.length; i++) {
      const h = heat[i];
      if (h < 0.08) continue;
      const col = i % cols;
      const row = (i / cols) | 0;
      dirtyTileCurr[((row / TILE_CELLS_Y) | 0) * tileCols + ((col / TILE_CELLS_X) | 0)] = 1;
      ctx.fillStyle = h > 0.5 ? `rgba(255,120,60,${h.toFixed(2)})` : `rgba(220,40,40,${(h * 1.6).toFixed(2)})`;
      ctx.fillText(h > 0.6 ? "*" : "·", col * cw + cw / 2, row * ch + ch / 2 + 1);
    }
  }

  /**
   * Every cell's dot twinkles on its own clock, is modulated by slow
   * caustic light bands, and flares cyan where the wake field is strong.
   * Dots are bucketed by colour/alpha so each bucket is one fillStyle.
   */
  private drawDots(t: number) {
    const { ctx, cols, rows, cw, ch, dotKind, dotPhase, dotFreq, energy, sharkFlag, sharkShadow, fishStamp, frameId, dirtyTileCurr, tileCols } = this;
    const { bucketOf, bucketOrder, bucketCounts } = this;
    const n = cols * rows;
    const SKIP = bucketCounts.length - 1;
    bucketCounts.fill(0);

    for (let i = 0; i < n; i++) {
      const e = energy[i];
      const kind = dotKind[i];
      if (sharkFlag[i] || fishStamp[i] === frameId || (kind === 0 && e < 0.45)) {
        bucketOf[i] = SKIP;
        continue;
      }
      let bucket: number;
      if (e > 0.45) {
        const level = clamp(Math.floor((e - 0.45) * 5), 0, ALPHA_LEVELS - 1);
        bucket = WAKE * ALPHA_LEVELS + level;
      } else {
        const col = i % cols;
        const row = (i / cols) | 0;
        // Dots stay bright and crisp; the twinkle is a gentle breathe, not a fade.
        const twinkle = 0.5 + 0.5 * Math.sin(t * dotFreq[i] + dotPhase[i]);
        const caustic = 0.85 + 0.15 * Math.sin(col * 0.11 + t * 0.35) * Math.sin(row * 0.17 - t * 0.27);
        let v = clamp((0.55 + 0.45 * twinkle) * caustic + e * 2, 0, 1);
        if (sharkShadow[i]) v *= 0.2;
        bucket = (kind - 1) * ALPHA_LEVELS + clamp(Math.floor(v * ALPHA_LEVELS), 0, ALPHA_LEVELS - 1);
      }
      bucketOf[i] = bucket;
      bucketCounts[bucket]++;
    }

    // Counting sort cells by bucket.
    const starts = new Int32Array(bucketCounts.length);
    for (let b = 1; b < bucketCounts.length; b++) starts[b] = starts[b - 1] + bucketCounts[b - 1];
    const cursor = starts.slice();
    for (let i = 0; i < n; i++) {
      const b = bucketOf[i];
      if (b !== SKIP) bucketOrder[cursor[b]++] = i;
    }

    const small = Math.max(2, Math.round(cw * 0.19));
    // On white the wake reads as bigger, centred squares (as in the demo video).
    const large = this.light ? Math.max(3, Math.round(cw * 0.3)) : small + 1;
    for (let b = 0; b < SKIP; b++) {
      const count = bucketCounts[b];
      if (!count) continue;
      ctx.fillStyle = this.dotStyles[b];
      const size = b >= WAKE * ALPHA_LEVELS ? large : small;
      const start = starts[b];
      for (let k = start; k < start + count; k++) {
        const i = bucketOrder[k];
        const col = i % cols;
        const row = (i / cols) | 0;
        dirtyTileCurr[((row / TILE_CELLS_Y) | 0) * tileCols + ((col / TILE_CELLS_X) | 0)] = 1;
        // Sit the dot low-right in its cell, as in the reference.
        ctx.fillRect(Math.round(col * cw + cw * 0.66 - size / 2), Math.round(row * ch + ch * 0.64 - size / 2), size, size);
      }
    }
  }
}

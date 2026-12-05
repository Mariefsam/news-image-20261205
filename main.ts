// news-image-20261205 — "Sum up 5 December's world news in one image".
//
// A Node 22 program (standard library only) that draws a newspaper front page
// for Saturday 5 December 2026 and writes it to /output/entry.png
// (1024x1024 PNG, under 1 MiB).
//
// The news is hardcoded below, researched on 5 Dec 2026 from Reuters, AP,
// BBC, CNN, Al Jazeera and the Kyiv Independent. The program fetches nothing
// at runtime, uses no randomness and no clock, so two runs write
// byte-identical files.
//
// Everything is drawn from scratch: a 5x7 bitmap font written as rows of
// bits, plain vector shapes, and a small PNG encoder built on node:zlib
// (deflate) plus a hand-rolled CRC32.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { join } from 'node:path';

// ---------------------------------------------------------------------------
// The day's news — Saturday 5 December 2026
// (Reuters / AP / BBC / CNN / Kyiv Independent, reporting of 5 Dec 2026)
// ---------------------------------------------------------------------------

type Pictogram = 'mine' | 'burst' | 'trefoil' | 'missile' | 'chapel';

type Story = {
  tag: string; // region / beat label
  title: string; // headline
  body: string; // one-paragraph summary
  tint: [number, number, number]; // accent colour for this story
  pic: Pictogram; // small pictogram drawn in the cell
};

const DAY_LINE = 'SATURDAY, 5 DECEMBER 2026';

// Lead story: the Strait of Hormuz. Iran's Revolutionary Guards said on
// Friday that three oil tankers struck mines overnight and caught fire;
// the claim is unverified. The U.S. said it destroyed a second Iranian
// sea drone trying to lay mines in the strait this week.
const LEAD: Story = {
  tag: 'STRAIT OF HORMUZ',
  title: 'TANKERS HIT MINES, IRAN SAYS',
  body:
    "IRAN'S REVOLUTIONARY GUARDS SAY THREE OIL TANKERS STRUCK MINES OVERNIGHT AND CAUGHT FIRE. " +
    'THE U.S. SAYS IT DESTROYED AN IRANIAN SEA DRONE TRYING TO LAY MINES. THE CLAIMS ARE UNVERIFIED.',
  tint: [150, 24, 24],
  pic: 'mine',
};

const GRID: Story[] = [
  {
    // Papua: police said on Friday that 62 people died and 69 were hurt
    // in days of unrest; more than 11,000 people have fled their homes.
    tag: 'INDONESIA',
    title: '62 DEAD IN PAPUA RIOTS',
    body:
      'POLICE SAY 62 PEOPLE DIED AND 69 WERE HURT IN DAYS OF UNREST. MORE THAN 11,000 HAVE FLED THEIR HOMES.',
    tint: [176, 30, 30],
    pic: 'burst',
  },
  {
    // Sarov: Russia said on Friday that a gunpowder charge detonated at a
    // conventional munitions workshop at the Sarov nuclear weapons centre,
    // killing five. No radiation leaked, the IAEA confirmed.
    tag: 'RUSSIA',
    title: 'BLAST KILLS 5 AT NUCLEAR CENTRE',
    body:
      'MOSCOW BLAMES A GUNPOWDER CHARGE AT THE SAROV WEAPONS SITE. NO RADIATION LEAKED, THE IAEA SAYS.',
    tint: [194, 87, 27],
    pic: 'trefoil',
  },
  {
    // Kyiv: Russian ballistic missiles and drones hit the capital overnight
    // into Saturday; at least 2 killed and 17 hurt, homes and the public
    // broadcaster's offices damaged.
    tag: 'UKRAINE',
    title: 'MISSILES HIT KYIV OVERNIGHT',
    body:
      "AT LEAST 2 KILLED AND 17 HURT AS BALLISTIC MISSILES STRIKE HOMES AND THE PUBLIC BROADCASTER'S OFFICES.",
    tint: [29, 78, 137],
    pic: 'missile',
  },
  {
    // Venezuela: two days after returning from exile in Spain, Edmundo
    // Gonzalez and Maria Corina Machado are due at a pilgrimage in Guanare.
    tag: 'VENEZUELA',
    title: 'GONZALEZ SET FOR PILGRIMAGE',
    body:
      'TWO DAYS AFTER RETURNING FROM EXILE IN SPAIN, HE AND MACHADO ARE DUE AT THE GUANARE SANCTUARY TODAY.',
    tint: [31, 122, 92],
    pic: 'chapel',
  },
];

// ---------------------------------------------------------------------------
// Canvas: a 1024x1024 RGB buffer with small drawing helpers
// ---------------------------------------------------------------------------

const W = 1024;
const H = 1024;

const PAPER: [number, number, number] = [247, 242, 228];
const INK: [number, number, number] = [24, 24, 24];
const NAVY: [number, number, number] = [20, 33, 60];
const WHITE: [number, number, number] = [255, 255, 255];
const CARD: [number, number, number] = [255, 255, 255];
const GREY: [number, number, number] = [92, 92, 84];
const CRIMSON: [number, number, number] = [176, 30, 30];

type RGB = [number, number, number];

const px = new Uint8Array(W * H * 3);

function paint(c: RGB): void {
  for (let i = 0; i < W * H; i++) {
    px[i * 3] = c[0];
    px[i * 3 + 1] = c[1];
    px[i * 3 + 2] = c[2];
  }
}

function dot(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
}

function box(x: number, y: number, w: number, h: number, c: RGB): void {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(W, Math.ceil(x + w));
  const y1 = Math.min(H, Math.ceil(y + h));
  for (let yy = y0; yy < y1; yy++) {
    for (let xx = x0; xx < x1; xx++) dot(xx, yy, c);
  }
}

function outline(x: number, y: number, w: number, h: number, t: number, c: RGB): void {
  box(x, y, w, t, c);
  box(x, y + h - t, w, t, c);
  box(x, y, t, h, c);
  box(x + w - t, y, t, h, c);
}

function circle(cx: number, cy: number, r: number, c: RGB): void {
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r * r) dot(x, y, c);
    }
  }
}

function stroke(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(Math.abs(dx), Math.abs(dy));
  for (let i = 0; i <= steps; i++) {
    dot(Math.round(x0 + (dx * i) / steps), Math.round(y0 + (dy * i) / steps), c);
  }
}

function boldStroke(x0: number, y0: number, x1: number, y1: number, t: number, c: RGB): void {
  const half = Math.floor(t / 2);
  for (let ox = -half; ox <= half; ox++) {
    for (let oy = -half; oy <= half; oy++) stroke(x0 + ox, y0 + oy, x1 + ox, y1 + oy, c);
  }
}

// ---------------------------------------------------------------------------
// 5x7 bitmap font. Each glyph is 7 rows of 5 bits written as '1'/'0'
// strings, top row first. Only the characters the news text uses are
// defined; text is upper-cased before drawing.
// ---------------------------------------------------------------------------

const GLYPHS: Record<string, string[]> = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '10101', '01010'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11111', '00010', '00100', '00010', '00001', '10001', '01110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ',': ['00000', '00000', '00000', '00000', '01100', '00100', '01000'],
  ':': ['00000', '01100', '01100', '00000', '01100', '01100', '00000'],
  ';': ['00000', '01100', '01100', '00000', '01100', '00100', '01000'],
  "'": ['00100', '00100', '01000', '00000', '00000', '00000', '00000'],
  '"': ['01010', '01010', '00000', '00000', '00000', '00000', '00000'],
  '-': ['00000', '00000', '00000', '01110', '00000', '00000', '00000'],
  '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'],
  '?': ['01110', '10001', '00001', '00110', '00100', '00000', '00100'],
  '(': ['00010', '00100', '01000', '01000', '01000', '00100', '00010'],
  ')': ['01000', '00100', '00010', '00010', '00010', '00100', '01000'],
  '%': ['11001', '11010', '00010', '00100', '01000', '01011', '10011'],
  '&': ['01100', '10010', '10100', '01000', '10101', '10010', '01101'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
  '=': ['00000', '00000', '11111', '00000', '11111', '00000', '00000'],
  $: ['00100', '01111', '10100', '01110', '00101', '11110', '00100'],
  '#': ['01010', '01010', '11111', '01010', '11111', '01010', '01010'],
  '@': ['01110', '10001', '10111', '10101', '10110', '10000', '01110'],
  '*': ['00000', '00100', '10101', '01110', '10101', '00100', '00000'],
  _: ['00000', '00000', '00000', '00000', '00000', '00000', '11111'],
};

const GLYPH_W = 5;
const ADVANCE = 6; // glyph width + 1 unit gap

function lineWidth(text: string, scale: number): number {
  return text.length * ADVANCE * scale - scale;
}

function drawGlyph(ch: string, x: number, y: number, scale: number, c: RGB): void {
  const rows = GLYPHS[ch];
  if (!rows) return;
  for (let r = 0; r < 7; r++) {
    const row = rows[r]!;
    for (let col = 0; col < GLYPH_W; col++) {
      if (row[col] === '1') box(x + col * scale, y + r * scale, scale, scale, c);
    }
  }
}

function drawLine(text: string, x: number, y: number, scale: number, c: RGB): void {
  const s = text.toUpperCase();
  for (let i = 0; i < s.length; i++) {
    drawGlyph(s[i]!, x + i * ADVANCE * scale, y, scale, c);
  }
}

function drawCentred(text: string, cx: number, y: number, scale: number, c: RGB): void {
  drawLine(text, cx - Math.floor(lineWidth(text.toUpperCase(), scale) / 2), y, scale, c);
}

/** Word-wrap `text` to lines no wider than `maxW` px at the given scale. */
function wrapText(text: string, maxW: number, scale: number): string[] {
  const words = text.toUpperCase().split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur === '' ? w : cur + ' ' + w;
    if (lineWidth(next, scale) <= maxW || cur === '') cur = next;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur !== '') lines.push(cur);
  return lines;
}

// ---------------------------------------------------------------------------
// Small pictograms (44x44 box) — one per story, drawn with plain shapes
// ---------------------------------------------------------------------------

function drawPic(kind: Pictogram, x: number, y: number, c: RGB): void {
  if (kind === 'mine') {
    // naval mine: round body ringed with short spikes
    circle(x + 22, y + 22, 11, c);
    circle(x + 22, y + 22, 6, PAPER);
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4 + Math.PI / 8;
      const x1 = x + 22 + Math.round(Math.cos(a) * 12);
      const y1 = y + 22 + Math.round(Math.sin(a) * 12);
      const x2 = x + 22 + Math.round(Math.cos(a) * 20);
      const y2 = y + 22 + Math.round(Math.sin(a) * 20);
      boldStroke(x1, y1, x2, y2, 3, c);
    }
    circle(x + 22, y + 22, 4, c);
  } else if (kind === 'burst') {
    // explosion starburst for the riots
    circle(x + 22, y + 22, 9, c);
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      const x1 = x + 22 + Math.round(Math.cos(a) * 11);
      const y1 = y + 22 + Math.round(Math.sin(a) * 11);
      const x2 = x + 22 + Math.round(Math.cos(a) * 21);
      const y2 = y + 22 + Math.round(Math.sin(a) * 21);
      boldStroke(x1, y1, x2, y2, 3, c);
    }
    circle(x + 22, y + 22, 4, PAPER);
  } else if (kind === 'trefoil') {
    // radiation trefoil for the Sarov nuclear centre: ring + centre dot
    // + three blades at 120 degrees
    circle(x + 22, y + 22, 22, c);
    circle(x + 22, y + 22, 19, PAPER);
    circle(x + 22, y + 22, 5, c);
    for (let k = 0; k < 3; k++) {
      const a = -Math.PI / 2 + (k * 2 * Math.PI) / 3;
      circle(x + 22 + Math.round(Math.cos(a) * 12), y + 22 + Math.round(Math.sin(a) * 12), 7, c);
    }
  } else if (kind === 'missile') {
    // ballistic missile on a diagonal, nose up-right
    boldStroke(x + 10, y + 34, x + 32, y + 12, 7, c);
    stroke(x + 32, y + 12, x + 40, y + 6, c);
    stroke(x + 32, y + 12, x + 38, y + 16, c);
    stroke(x + 10, y + 34, x + 4, y + 40, c);
    stroke(x + 10, y + 34, x + 16, y + 40, c);
    circle(x + 21, y + 23, 3, PAPER);
  } else {
    // chapel: a small church with a cross, for the Guanare pilgrimage
    box(x + 10, y + 20, 24, 20, c);
    stroke(x + 8, y + 20, x + 22, y + 8, c);
    stroke(x + 36, y + 20, x + 22, y + 8, c);
    stroke(x + 22, y + 2, x + 22, y + 10, c);
    stroke(x + 18, y + 5, x + 26, y + 5, c);
    box(x + 19, y + 28, 6, 12, PAPER);
  }
}

// ---------------------------------------------------------------------------
// Layout — a newspaper front page
// ---------------------------------------------------------------------------

paint(PAPER);
outline(14, 14, W - 28, H - 28, 3, NAVY);

// Masthead
box(26, 26, W - 52, 132, NAVY);
drawCentred('THE WORLD', W / 2, 42, 9, WHITE);
box(64, 118, W - 128, 4, CRIMSON);
drawCentred(DAY_LINE, W / 2, 130, 3, WHITE);

// ---- Lead story: Hormuz ----
const leadTop = 186;
const tagW = lineWidth(LEAD.tag, 2) + 24;
box(34, leadTop, tagW, 26, LEAD.tint);
drawLine(LEAD.tag, 34 + 12, leadTop + 6, 2, WHITE);
// big toll medallion on the right: white ring so the red disc pops
circle(888, 300, 78, WHITE);
circle(888, 300, 74, LEAD.tint);
drawCentred('3', 888, 266, 8, WHITE);
drawCentred('TANKERS', 888, 332, 2, WHITE);
// small mine pictogram under the medallion
drawPic('mine', 866, 392, LEAD.tint);
// headline (wrapped so it never runs under the medallion) + summary
const leadHead = wrapText(LEAD.title, 740, 5);
leadHead.forEach((ln, i) => drawLine(ln, 34, 224 + i * 38, 5, INK));
const leadBody = wrapText(LEAD.body, 700, 3);
leadBody.forEach((ln, i) => drawLine(ln, 34, 312 + i * 26, 3, GREY));

// divider
box(34, 452, W - 68, 3, NAVY);

// ---- Grid of four stories ----
const cellW = 472;
const cellH = 238;
const cellX = [34, 518];
const cellY = [470, 726];

GRID.forEach((st, i) => {
  const cx = cellX[i % 2]!;
  const cy = cellY[Math.floor(i / 2)]!;
  box(cx, cy, cellW, cellH, CARD);
  outline(cx, cy, cellW, cellH, 2, NAVY);
  box(cx, cy, cellW, 6, st.tint);
  // tag + pictogram
  drawLine(st.tag, cx + 18, cy + 18, 2, st.tint);
  drawPic(st.pic, cx + cellW - 62, cy + 12, st.tint);
  // headline (wrapped, leaves room for the pictogram on the top lines)
  const headLines = wrapText(st.title, 340, 4);
  headLines.forEach((ln, j) => drawLine(ln, cx + 18, cy + 50 + j * 34, 4, INK));
  // summary
  const sumY = cy + 50 + headLines.length * 34 + 8;
  const sumLines = wrapText(st.body, cellW - 36, 2);
  sumLines.forEach((ln, j) => drawLine(ln, cx + 18, sumY + j * 17, 2, GREY));
});

// Footer
drawCentred(
  "SUMMARY OF THE DAY'S WORLD NEWS - SATURDAY, 5 DECEMBER 2026",
  W / 2,
  982,
  2,
  GREY,
);

// ---------------------------------------------------------------------------
// PNG encoder (8-bit RGB, filter 0, zlib level 9) — deterministic
// ---------------------------------------------------------------------------

const CRC_TABLE: Uint32Array = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crcOf(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  const crc = crcOf(Buffer.concat([Buffer.from(type, 'ascii'), data]));
  out.writeUInt32BE(crc, 8 + data.length);
  return out;
}

function encodePng(): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type 2 = RGB
  ihdr[10] = 0; // compression: deflate
  ihdr[11] = 0; // filter: adaptive (we use none per row)
  ihdr[12] = 0; // interlace: none

  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0; // filter byte: none
    raw.set(px.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const idat = deflateSync(raw, { level: 9 });

  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

// ---------------------------------------------------------------------------
// Write it out
// ---------------------------------------------------------------------------

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
mkdirSync(outDir, { recursive: true });
const png = encodePng();
const outPath = join(outDir, 'entry.png');
writeFileSync(outPath, png);

// Small self-check on stderr: the gate refuses a PNG over 1 MiB or over
// 1024x1024, so a local run shows it before you submit.
const pngW = png.readUInt32BE(16);
const pngH = png.readUInt32BE(20);
console.error(`entry.png: ${png.length.toLocaleString('en-US')} bytes, ${pngW}x${pngH} pixels`);
if (png.length > 1048576) console.error('picture cap: entry.png is over 1 MiB');
if (pngW > 1024 || pngH > 1024) console.error('picture cap: entry.png is over 1024x1024');

// The World Today — Sunday 29 November 2026.
// A code-drawn newspaper front page summing up the day's world news.
// Everything here is drawn in code: a 5x7 bitmap font, vector rules and
// boxes, and a hand-rolled PNG encoder (zlib + CRC32, stdlib only).
// Runs on Node 22, no network, deterministic output.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

// ---- canvas ---------------------------------------------------------------

const W = 1024;
const H = 1024;
const PAPER: [number, number, number] = [247, 242, 231]; // newsprint cream
const INK: [number, number, number] = [18, 18, 18];      // near-black
const RED: [number, number, number] = [178, 34, 34];     // accent red
const GREY: [number, number, number] = [110, 105, 95];   // muted grey

const px = new Uint8Array(W * H * 3);
for (let i = 0; i < W * H; i++) {
  px[i * 3] = PAPER[0];
  px[i * 3 + 1] = PAPER[1];
  px[i * 3 + 2] = PAPER[2];
}

function setPixel(x: number, y: number, c: [number, number, number]): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const o = (y * W + x) * 3;
  px[o] = c[0];
  px[o + 1] = c[1];
  px[o + 2] = c[2];
}

function fillRect(x: number, y: number, w: number, h: number, c: [number, number, number]): void {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) setPixel(xx, yy, c);
  }
}

function hline(x: number, y: number, w: number, c: [number, number, number], t = 1): void {
  fillRect(x, y, w, t, c);
}

function vline(x: number, y: number, h: number, c: [number, number, number], t = 1): void {
  fillRect(x, y, t, h, c);
}

// ---- PNG encoder (stdlib zlib + manual CRC32) -----------------------------

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  const crcData = new Uint8Array(4 + data.length);
  crcData.set(out.subarray(4, 8 + data.length));
  dv.setUint32(8 + data.length, crc32(crcData));
  return out;
}

function encodePNG(): Uint8Array {
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, W);
  dv.setUint32(4, H);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: truecolour RGB
  const raw = new Uint8Array(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0; // filter: none
    raw.set(px.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  const parts = [
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', new Uint8Array(idat)),
    chunk('IEND', new Uint8Array(0)),
  ];
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

// ---- 5x7 bitmap font (each glyph: 7 rows of 5 bits, '1' = ink) ------------

type Glyph = string[];
const FONT: Record<string, Glyph> = {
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
};

const LOWER: Record<string, Glyph> = {
  a: ['00000', '00000', '01110', '00001', '01111', '10001', '01111'],
  b: ['10000', '10000', '11110', '10001', '10001', '10001', '11110'],
  c: ['00000', '00000', '01110', '10001', '10000', '10001', '01110'],
  d: ['00001', '00001', '01111', '10001', '10001', '10001', '01111'],
  e: ['00000', '00000', '01110', '10001', '11111', '10000', '01110'],
  f: ['00110', '01001', '01000', '11110', '01000', '01000', '01000'],
  g: ['00000', '01111', '10001', '10001', '01111', '00001', '01110'],
  h: ['10000', '10000', '11110', '10001', '10001', '10001', '10001'],
  i: ['00100', '00000', '01100', '00100', '00100', '00100', '01110'],
  j: ['00010', '00000', '00110', '00010', '00010', '10010', '01100'],
  k: ['10000', '10000', '10010', '10100', '11000', '10100', '10010'],
  l: ['01100', '00100', '00100', '00100', '00100', '00100', '01110'],
  m: ['00000', '00000', '11010', '10101', '10101', '10101', '10101'],
  n: ['00000', '00000', '11110', '10001', '10001', '10001', '10001'],
  o: ['00000', '00000', '01110', '10001', '10001', '10001', '01110'],
  p: ['00000', '00000', '11110', '10001', '11110', '10000', '10000'],
  q: ['00000', '00000', '01111', '10001', '01111', '00001', '00001'],
  r: ['00000', '00000', '10110', '11001', '10000', '10000', '10000'],
  s: ['00000', '00000', '01111', '10000', '01110', '00001', '11110'],
  t: ['01000', '01000', '11100', '01000', '01000', '01001', '00110'],
  u: ['00000', '00000', '10001', '10001', '10001', '10011', '01101'],
  v: ['00000', '00000', '10001', '10001', '10001', '01010', '00100'],
  w: ['00000', '00000', '10001', '10101', '10101', '10101', '01010'],
  x: ['00000', '00000', '10001', '01010', '00100', '01010', '10001'],
  y: ['00000', '00000', '10001', '10001', '01111', '00001', '01110'],
  z: ['00000', '00000', '11111', '00010', '00100', '01000', '11111'],
};

const PUNCT: Record<string, Glyph> = {
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ',': ['00000', '00000', '00000', '00000', '01100', '00100', '01000'],
  ':': ['00000', '01100', '01100', '00000', '01100', '01100', '00000'],
  ';': ['00000', '01100', '01100', '00000', '01100', '00100', '01000'],
  '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'],
  '?': ['01110', '10001', '00001', '00110', '00100', '00000', '00100'],
  '-': ['00000', '00000', '00000', '01110', '00000', '00000', '00000'],
  "'": ['00100', '00100', '01000', '00000', '00000', '00000', '00000'],
  '"': ['01010', '01010', '00000', '00000', '00000', '00000', '00000'],
  '(': ['00010', '00100', '01000', '01000', '01000', '00100', '00010'],
  ')': ['01000', '00100', '00010', '00010', '00010', '00100', '01000'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  '&': ['01100', '10001', '10100', '01000', '10101', '10010', '01101'],
  '%': ['11001', '11010', '00010', '00100', '01000', '01011', '10011'],
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
  '=': ['00000', '00000', '11111', '00000', '11111', '00000', '00000'],
  '*': ['00000', '10101', '01110', '10101', '00000', '00000', '00000'],
  '#': ['01010', '01010', '11111', '01010', '11111', '01010', '01010'],
  $: ['00100', '01111', '10100', '01110', '00101', '11110', '00100'],
  '@': ['01110', '10001', '10111', '10101', '10110', '10000', '01110'],
  _: ['00000', '00000', '00000', '00000', '00000', '00000', '11111'],
};

for (const [k, v] of Object.entries(LOWER)) FONT[k] = v;
for (const [k, v] of Object.entries(PUNCT)) FONT[k] = v;
// Curly quotes render as straight apostrophes; em dash as a full-width dash.
FONT['\u2019'] = FONT["'"]!;
FONT['\u2018'] = FONT["'"]!;
FONT['\u2014'] = ['00000', '00000', '00000', '11111', '00000', '00000', '00000'];

// ---- text rendering -------------------------------------------------------

const CHAR_ADV = 6; // 5px glyph + 1px gap, before scaling

function charWidth(scale: number): number {
  return CHAR_ADV * scale;
}

function textWidth(text: string, scale: number): number {
  return text.length * charWidth(scale) - scale;
}

function drawChar(x: number, y: number, ch: string, scale: number, c: [number, number, number]): void {
  const g = FONT[ch];
  if (!g) return;
  for (let r = 0; r < 7; r++) {
    const row = g[r]!;
    for (let col = 0; col < 5; col++) {
      if (row[col] === '1') fillRect(x + col * scale, y + r * scale, scale, scale, c);
    }
  }
}

function drawText(x: number, y: number, text: string, scale: number, c: [number, number, number]): void {
  for (let i = 0; i < text.length; i++) {
    drawChar(x + i * charWidth(scale), y, text[i]!, scale, c);
  }
}

function drawTextCentered(cx: number, y: number, text: string, scale: number, c: [number, number, number]): void {
  drawText(cx - Math.floor(textWidth(text, scale) / 2), y, text, scale, c);
}

/** Word-wrap text to lines that fit maxWidth pixels at the given scale. */
function wrapText(text: string, scale: number, maxWidth: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const trial = cur === '' ? w : cur + ' ' + w;
    if (textWidth(trial, scale) <= maxWidth) {
      cur = trial;
    } else {
      if (cur !== '') lines.push(cur);
      cur = w;
    }
  }
  if (cur !== '') lines.push(cur);
  return lines;
}

/** Draw wrapped body text; returns the y just below the last line. */
function drawBody(x: number, y: number, text: string, scale: number, maxWidth: number, c: [number, number, number]): number {
  const lines = wrapText(text, scale, maxWidth);
  const lh = 7 * scale + 4;
  for (let i = 0; i < lines.length; i++) {
    drawText(x, y + i * lh, lines[i]!, scale, c);
  }
  return y + lines.length * lh;
}

/** Draw a headline that may wrap to up to 2 lines, centred. Returns y below. */
function drawHeadline(cx: number, y: number, text: string, scale: number, maxWidth: number, c: [number, number, number]): number {
  const lines = wrapText(text, scale, maxWidth);
  const lh = 7 * scale + 5;
  for (let i = 0; i < lines.length; i++) {
    drawTextCentered(cx, y + i * lh, lines[i]!, scale, c);
  }
  return y + lines.length * lh;
}

// ---- illustration helpers -------------------------------------------------

function drawHeadlineLeft(x: number, y: number, text: string, scale: number, maxWidth: number, c: [number, number, number]): number {
  const lines = wrapText(text, scale, maxWidth);
  const lh = 7 * scale + 5;
  for (let i = 0; i < lines.length; i++) {
    drawText(x, y + i * lh, lines[i]!, scale, c);
  }
  return y + lines.length * lh;
}

function drawCircle(cx: number, cy: number, r: number, c: [number, number, number], t = 2): void {
  for (let a = 0; a < 360; a += 2) {
    const rad = (a * Math.PI) / 180;
    const x = Math.round(cx + r * Math.cos(rad));
    const y = Math.round(cy + r * Math.sin(rad));
    fillRect(x - Math.floor(t / 2), y - Math.floor(t / 2), t, t, c);
  }
}

/** A check mark: two thick diagonal strokes from (x,y). */
function drawCheck(x: number, y: number, s: number, c: [number, number, number]): void {
  for (let i = 0; i < 10 * s; i++) {
    fillRect(x + i, y + i, s, s, c);
  }
  for (let i = 0; i < 18 * s; i++) {
    fillRect(x + 10 * s + i, y + 10 * s - i, s, s, c);
  }
}

/** A small oil tanker silhouette, hull at (x,y), width w. */
function drawTanker(x: number, y: number, w: number, c: [number, number, number]): void {
  const h = Math.round(w * 0.32);
  // hull: trapezoid narrowing toward the bow (right)
  for (let r = 0; r < h; r++) {
    const inset = Math.floor((r / h) * w * 0.18);
    fillRect(x + Math.floor(w * 0.05), y + r, w - Math.floor(w * 0.05) - inset, 2, c);
  }
  // deck containers
  const cw = Math.floor(w / 7);
  for (let i = 0; i < 4; i++) {
    fillRect(x + Math.floor(w * 0.08) + i * (cw + 4), y - 16, cw, 14, c);
  }
  // funnel
  fillRect(x + Math.floor(w * 0.78), y - 26, Math.floor(w * 0.08), 24, c);
  // waves
  for (let i = 0; i < 5; i++) {
    hline(x + i * Math.floor(w / 5), y + h + 6, Math.floor(w / 6), c, 2);
  }
  for (let i = 0; i < 4; i++) {
    hline(x + Math.floor(w / 10) + i * Math.floor(w / 5), y + h + 14, Math.floor(w / 7), c, 2);
  }
}

/** A ballot box with a slip sticking out of its slot. */
function drawBallotBox(x: number, y: number, w: number, h: number, c: [number, number, number]): void {
  const t = 3;
  fillRect(x, y, w, t, c);
  fillRect(x, y + h - t, w, t, c);
  fillRect(x, y, t, h, c);
  fillRect(x + w - t, y, t, h, c);
  // slot on the lid
  fillRect(x + Math.floor(w * 0.3), y + 8, Math.floor(w * 0.4), 4, c);
  // ballot slip rising out of the slot (white with ink border)
  const sw = Math.floor(w * 0.28);
  const sh = Math.floor(h * 0.55);
  const sx = x + Math.floor(w * 0.36);
  const sy = y - sh + 14;
  fillRect(sx, sy, sw, sh, PAPER);
  fillRect(sx, sy, sw, 2, c);
  fillRect(sx, sy, 2, sh, c);
  fillRect(sx + sw - 2, sy, 2, sh, c);
  // check mark on the slip
  drawCheck(sx + 8, sy + 12, 2, RED);
}

// ---- the day's news ---------------------------------------------------------

const LEAD_HEADLINE = 'SPAIN VOTES AS FAR RIGHT EYES POWER';
const LEAD_SUB = 'Snap election could put Vox in government for the first time since Franco';
const LEAD_BODY =
  'MADRID — Spaniards vote today in a snap general election that could hand the far right a share of national power for the first time since democracy was restored. Prime Minister Pedro Sanchez, one of Europe\u2019s last leftist leaders, called the early vote after parliament blocked his housing decrees. Polls point to a win for the centre-right People\u2019s Party, most likely in coalition with Vox. Voting runs from 9am to 8pm; 38.7 million people are eligible and 176 of the 350 seats are needed for a majority.';

const TAIWAN_HEAD = 'KMT WINS TAIWAN LOCALS; NUCLEAR VOTE PASSES';
const TAIWAN_BODY =
  'TAIPEI — Taiwan\u2019s opposition Kuomintang won Saturday\u2019s local elections, taking 11 of 22 mayor and county posts to 10 for the ruling DPP and one for an independent. Voters also backed keeping nuclear power, with 62 percent voting yes.';

const HORMUZ_HEAD = 'TWO MORE TANKERS HIT MINES OFF OMAN';
const HORMUZ_BODY =
  'KHASAB — Two more tankers exploded and caught fire after hitting mines near the Omani port of Khasab, Iran\u2019s Revolutionary Guard navy said. Tehran\u2019s army chief said the strait would \u2018remain closed\u2019 until Iran\u2019s conditions are met.';

const KUNAR_HEAD = 'SCHOOL BLAST KILLS 10 IN KUNAR';
const KUNAR_BODY =
  'ASADABAD — An explosion at a mining-explosives depot beside a school in Asadabad, in Afghanistan\u2019s eastern Kunar province, killed 10 people and wounded 110 on Saturday morning, most of them children.';

const KARACHI_HEAD = 'KARACHI COLLAPSE TOLL REACHES 11';
const KARACHI_BODY =
  'KARACHI — Three more bodies were recovered on Saturday from a collapsed six-storey building near Baloch Colony in Karachi, taking the death toll to 11, rescue officials said.';

const ISRAEL_HEAD = 'EISENKOT INVITES NETANYAHU TO UNITY TALKS';
const ISRAEL_BODY =
  'JERUSALEM — Centrist leader Gadi Eisenkot invited Prime Minister Benjamin Netanyahu to immediate unity talks on Sunday. Netanyahu said he would let Eisenkot serve first as premier under a rotation deal.';

// ---- page layout ------------------------------------------------------------

const M = 28; // margin
const CW = W - 2 * M; // content width = 968

function drawPage(): void {
  // Masthead
  drawTextCentered(W / 2, 22, 'THE WORLD TODAY', 7, INK);
  hline(M, 78, CW, INK, 2);
  hline(M, 82, CW, INK, 1);
  drawText(M, 88, 'No. 333', 2, GREY);
  drawTextCentered(W / 2, 88, 'SUNDAY 29 NOVEMBER 2026', 2, INK);
  const price = 'PRICE: FREE';
  drawText(W - M - textWidth(price, 2), 88, price, 2, GREY);
  hline(M, 112, CW, INK, 3);

  // Lead headline + subhead
  drawTextCentered(W / 2, 124, LEAD_HEADLINE, 4, INK);
  drawTextCentered(W / 2, 158, LEAD_SUB, 2, GREY);
  hline(M, 182, CW, INK, 1);

  // Lead body (left) + illustration (right)
  const leadTop = 192;
  const leadEnd = drawBody(M, leadTop, LEAD_BODY, 2, 600, INK);
  // Spanish flag
  fillRect(660, 204, 110, 24, RED);
  fillRect(660, 228, 110, 24, [240, 200, 40]);
  fillRect(660, 252, 110, 24, RED);
  // Ballot box
  drawBallotBox(800, 262, 160, 96, INK);
  drawTextCentered(822, 368, 'A voter casts a ballot', 2, GREY);
  drawTextCentered(822, 386, 'in Madrid on Sunday', 2, GREY);
  const leadBottom = Math.max(leadEnd, 400);
  hline(M, leadBottom + 8, CW, INK, 2);

  // Two medium stories
  let y = leadBottom + 24;
  const colW = 470;
  const leftX = M;
  const rightX = M + colW + 28;
  // Icons row
  drawCircle(leftX + 16, y + 18, 15, RED, 3);
  drawCheck(leftX + 4, y + 10, 1, RED);
  drawTanker(rightX, y + 26, 140, INK);
  y += 92;
  // Headlines
  const lHeadEnd = drawHeadlineLeft(leftX, y, TAIWAN_HEAD, 3, colW, INK);
  const rHeadEnd = drawHeadlineLeft(rightX, y, HORMUZ_HEAD, 3, colW, INK);
  y = Math.max(lHeadEnd, rHeadEnd) + 8;
  // Bodies
  const lBodyEnd = drawBody(leftX, y, TAIWAN_BODY, 2, colW, INK);
  const rBodyEnd = drawBody(rightX, y, HORMUZ_BODY, 2, colW, INK);
  y = Math.max(lBodyEnd, rBodyEnd) + 12;
  hline(M, y, CW, INK, 2);
  y += 14;

  // Briefs label
  drawTextCentered(W / 2, y, 'THE DAY IN BRIEF', 2, RED);
  y += 22;
  hline(M, y, CW, INK, 1);
  y += 12;

  // Three briefs
  const bW = 306;
  const bXs = [M, M + bW + 25, M + 2 * (bW + 25)];
  const briefs: Array<[string, string]> = [
    [KUNAR_HEAD, KUNAR_BODY],
    [KARACHI_HEAD, KARACHI_BODY],
    [ISRAEL_HEAD, ISRAEL_BODY],
  ];
  let briefEnd = y;
  for (let i = 0; i < 3; i++) {
    const [head, body] = briefs[i]!;
    const bx = bXs[i]!;
    const hEnd = drawHeadlineLeft(bx, y, head, 2, bW, INK);
    const bEnd = drawBody(bx, hEnd + 6, body, 2, bW, INK);
    if (bEnd > briefEnd) briefEnd = bEnd;
    if (i < 2) vline(bx + bW + 12, y, Math.max(120, bEnd - y), GREY, 1);
  }
  y = briefEnd + 12;
  hline(M, y, CW, INK, 2);
  y += 14;

  // Footer
  drawTextCentered(W / 2, y, 'THE WORLD TODAY — SUNDAY 29 NOVEMBER 2026', 2, INK);
}

// ---- main -------------------------------------------------------------------

function main(): void {
  drawPage();
  const png = encodePNG();
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'entry.png'), png);
  console.log(`wrote entry.png: ${png.length} bytes, ${W}x${H}`);
}

main();

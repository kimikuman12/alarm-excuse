// alarm-excuse — the funniest one-line excuse your alarm clock ever caused.
//
// The entry is a single line (141 of the allowed 200 characters). This
// program writes it to /output/entry.txt for the judge, and renders three
// poster screenshots of the crime scene with a small stdlib-only PNG
// rasterizer (node:zlib + a 5x7 bitmap font): the excuse itself next to the
// offending clock, the dream keynote it caused, and the alarm log that
// proves nine snoozes happened entirely inside a dream.
//
// No dependencies. Deterministic: same bytes on every run.

const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const LINE =
  "Sorry, my 7:00 alarm rang in my dream, so I snoozed it 9 times, " +
  "keynoted my pillow for 20 minutes, and woke at 9:47 sure I'd already arrived.";

// ---------------------------------------------------------------- palette
const INK = [24, 20, 44]; // deep violet ink
const DAWN_TOP = [18, 16, 52];
const DAWN_BOT = [74, 38, 84];
const CREAM = [255, 244, 220];
const PAPER = [252, 249, 240];
const AMBER = [255, 176, 66];
const RED = [226, 66, 66];
const TEAL = [45, 196, 182];
const LILAC = [176, 164, 224];
const GREY = [158, 150, 188];
const DARK_PANEL = [26, 22, 58];

// ------------------------------------------------------------------- font
// 5x7 bitmap glyphs, one string of 7 rows joined by "/". Display text is
// uppercased; the judged line itself keeps its natural case in entry.txt.
const GLYPHS = {
  A: "01110/10001/10001/11111/10001/10001/10001",
  B: "11110/10001/10001/11110/10001/10001/11110",
  C: "01110/10001/10000/10000/10000/10001/01110",
  D: "11100/10010/10001/10001/10001/10010/11100",
  E: "11111/10000/10000/11110/10000/10000/11111",
  F: "11111/10000/10000/11110/10000/10000/10000",
  G: "01110/10001/10000/10111/10001/10001/01111",
  H: "10001/10001/10001/11111/10001/10001/10001",
  I: "01110/00100/00100/00100/00100/00100/01110",
  J: "00111/00010/00010/00010/00010/10010/01100",
  K: "10001/10010/10100/11000/10100/10010/10001",
  L: "10000/10000/10000/10000/10000/10000/11111",
  M: "10001/11011/10101/10101/10001/10001/10001",
  N: "10001/11001/10101/10011/10001/10001/10001",
  O: "01110/10001/10001/10001/10001/10001/01110",
  P: "11110/10001/10001/11110/10000/10000/10000",
  Q: "01110/10001/10001/10001/10101/10010/01101",
  R: "11110/10001/10001/11110/10100/10010/10001",
  S: "01111/10000/10000/01110/00001/00001/11110",
  T: "11111/00100/00100/00100/00100/00100/00100",
  U: "10001/10001/10001/10001/10001/10001/01110",
  V: "10001/10001/10001/10001/10001/01010/00100",
  W: "10001/10001/10001/10101/10101/10101/01010",
  X: "10001/01010/00100/00100/00100/01010/10001",
  Y: "10001/10001/01010/00100/00100/00100/00100",
  Z: "11111/00001/00010/00100/01000/10000/11111",
  "0": "01110/10001/10011/10101/11001/10001/01110",
  "1": "00100/01100/00100/00100/00100/00100/01110",
  "2": "01110/10001/00001/00010/00100/01000/11111",
  "3": "11111/00010/00100/00010/00001/10001/01110",
  "4": "00010/00110/01010/10010/11111/00010/00010",
  "5": "11111/10000/11110/00001/00001/10001/01110",
  "6": "00110/01000/10000/11110/10001/10001/01110",
  "7": "11111/00001/00010/00100/01000/01000/01000",
  "8": "01110/10001/10001/01110/10001/10001/01110",
  "9": "01110/10001/10001/01111/00001/00010/01100",
  ".": "00000/00000/00000/00000/00000/01100/01100",
  ",": "00000/00000/00000/00000/01100/00100/01000",
  "'": "00100/00100/01000/00000/00000/00000/00000",
  '"': "01010/01010/01010/00000/00000/00000/00000",
  "!": "00100/00100/00100/00100/00100/00000/00100",
  "?": "01110/10001/00001/00010/00100/00000/00100",
  "-": "00000/00000/00000/01110/00000/00000/00000",
  ":": "00000/01100/01100/00000/01100/01100/00000",
  ";": "00000/01100/01100/00000/01100/00100/01000",
  "(": "00010/00100/01000/01000/01000/00100/00010",
  ")": "01000/00100/00010/00010/00010/00100/01000",
  "/": "00001/00001/00010/00100/01000/10000/10000",
  "%": "11001/11010/00010/00100/01000/01011/10011",
  "+": "00000/00100/00100/01110/00100/00100/00000",
  "=": "00000/00000/01110/00000/01110/00000/00000",
  ">": "01000/00100/00010/00001/00010/00100/01000",
  "<": "00010/00100/01000/10000/01000/00100/00010",
  "#": "01010/01010/11111/01010/11111/01010/01010",
  "*": "00000/10101/01110/10101/00000/00000/00000",
  " ": "00000/00000/00000/00000/00000/00000/00000",
};

// ----------------------------------------------------------------- canvas
function makeCanvas(w, h) {
  const px = Buffer.alloc(w * h * 3);
  const cv = { w, h, px };
  cv.set = (x, y, c) => {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const i = (y * w + x) * 3;
    px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2];
  };
  cv.rect = (x, y, rw, rh, c) => {
    for (let j = Math.max(0, y); j < Math.min(h, y + rh); j++)
      for (let i = Math.max(0, x); i < Math.min(w, x + rw); i++) cv.set(i, j, c);
  };
  cv.roundRect = (x, y, rw, rh, r, c) => {
    for (let j = y; j < y + rh; j++)
      for (let i = x; i < x + rw; i++) {
        const dx = Math.max(x + r - i, i - (x + rw - r - 1), 0);
        const dy = Math.max(y + r - j, j - (y + rh - r - 1), 0);
        if (dx * dx + dy * dy <= r * r) cv.set(i, j, c);
      }
  };
  cv.circle = (cx, cy, r, c) => {
    for (let j = cy - r; j <= cy + r; j++)
      for (let i = cx - r; i <= cx + r; i++)
        if ((i - cx) * (i - cx) + (j - cy) * (j - cy) <= r * r) cv.set(i, j, c);
  };
  cv.ring = (cx, cy, r, t, c) => {
    for (let j = cy - r; j <= cy + r; j++)
      for (let i = cx - r; i <= cx + r; i++) {
        const d = Math.sqrt((i - cx) * (i - cx) + (j - cy) * (j - cy));
        if (d <= r && d > r - t) cv.set(i, j, c);
      }
  };
  cv.line = (x0, y0, x1, y1, t, c) => {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let s = 0; s <= steps; s++) {
      const x = x0 + ((x1 - x0) * s) / steps;
      const y = y0 + ((y1 - y0) * s) / steps;
      cv.circle(Math.round(x), Math.round(y), Math.floor(t / 2), c);
    }
  };
  cv.gradient = (top, bot) => {
    for (let j = 0; j < h; j++) {
      const f = j / (h - 1);
      const c = [
        Math.round(top[0] + (bot[0] - top[0]) * f),
        Math.round(top[1] + (bot[1] - top[1]) * f),
        Math.round(top[2] + (bot[2] - top[2]) * f),
      ];
      cv.rect(0, j, w, 1, c);
    }
  };
  // Text: scale = pixels per glyph cell. Advance is 6 cells per character.
  cv.textW = (s, scale) => s.length * 6 * scale - scale;
  cv.text = (s, x, y, scale, c) => {
    let cx = x;
    for (const raw of s.toUpperCase()) {
      const glyph = GLYPHS[raw] || GLYPHS["?"];
      const rows = glyph.split("/");
      for (let r = 0; r < 7; r++)
        for (let col = 0; col < 5; col++)
          if (rows[r][col] === "1")
            cv.rect(cx + col * scale, y + r * scale, scale, scale, c);
      cx += 6 * scale;
    }
    return cx - x;
  };
  cv.textCentered = (s, cx, y, scale, c) =>
    cv.text(s, Math.round(cx - cv.textW(s, scale) / 2), y, scale, c);
  return cv;
}

// --------------------------------------------------------------- PNG out
const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++)
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePng(cv) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(cv.w, 0);
  ihdr.writeUInt32BE(cv.h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // truecolor RGB
  const raw = Buffer.alloc(cv.h * (1 + cv.w * 3));
  for (let j = 0; j < cv.h; j++) {
    raw[j * (1 + cv.w * 3)] = 0; // filter: none
    cv.px.copy(raw, j * (1 + cv.w * 3) + 1, j * cv.w * 3, (j + 1) * cv.w * 3);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ------------------------------------------------------------- scene bits
// The accused: a twin-bell alarm clock. Hands are set from a 24h time so
// the 7:00 dream clock and the 9:47 wake-up clock are the same object.
function alarmClock(cv, cx, cy, r, hour, minute, body) {
  // bells + hammer
  cv.circle(cx - Math.round(r * 0.78), cy - Math.round(r * 0.82), Math.round(r * 0.34), AMBER);
  cv.circle(cx + Math.round(r * 0.78), cy - Math.round(r * 0.82), Math.round(r * 0.34), AMBER);
  cv.line(cx - Math.round(r * 0.6), cy - Math.round(r * 0.62), cx - Math.round(r * 0.3), cy - Math.round(r * 0.92), 8, INK);
  cv.line(cx + Math.round(r * 0.6), cy - Math.round(r * 0.62), cx + Math.round(r * 0.3), cy - Math.round(r * 0.92), 8, INK);
  cv.circle(cx, cy - Math.round(r * 1.02), Math.round(r * 0.13), INK);
  // legs
  cv.line(cx - Math.round(r * 0.55), cy + Math.round(r * 0.82), cx - Math.round(r * 0.78), cy + Math.round(r * 1.22), 10, INK);
  cv.line(cx + Math.round(r * 0.55), cy + Math.round(r * 0.82), cx + Math.round(r * 0.78), cy + Math.round(r * 1.22), 10, INK);
  // body + face
  cv.circle(cx, cy, r, body);
  cv.circle(cx, cy, Math.round(r * 0.84), PAPER);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const big = i % 3 === 0;
    cv.circle(
      cx + Math.round(Math.sin(a) * r * 0.7),
      cy - Math.round(Math.cos(a) * r * 0.7),
      big ? Math.max(4, Math.round(r * 0.055)) : Math.max(2, Math.round(r * 0.032)),
      INK
    );
  }
  const ha = (((hour % 12) + minute / 60) / 12) * Math.PI * 2;
  const ma = (minute / 60) * Math.PI * 2;
  cv.line(cx, cy, cx + Math.round(Math.sin(ha) * r * 0.48), cy - Math.round(Math.cos(ha) * r * 0.48), Math.max(6, Math.round(r * 0.09)), INK);
  cv.line(cx, cy, cx + Math.round(Math.sin(ma) * r * 0.68), cy - Math.round(Math.cos(ma) * r * 0.68), Math.max(5, Math.round(r * 0.07)), RED);
  cv.circle(cx, cy, Math.max(6, Math.round(r * 0.09)), RED);
}

// A pillow: rounded slab, stitched inner seam, squashed corners.
function pillow(cv, x, y, w, h, c, seam) {
  cv.roundRect(x, y, w, h, Math.round(h * 0.42), c);
  cv.roundRect(x + 14, y + 12, w - 28, h - 24, Math.round(h * 0.34), seam);
  cv.roundRect(x + 22, y + 18, w - 44, h - 36, Math.round(h * 0.3), c);
}

// Snooze timeline: nine dream snoozes between the 7:00 ring and 9:47.
function snoozeBar(cv, x, y, w) {
  cv.roundRect(x, y, w, 34, 8, [44, 34, 88]);
  for (let i = 0; i < 9; i++) {
    const sx = x + 18 + i * Math.round((w - 120) / 8);
    cv.circle(sx, y + 17, 11, i === 8 ? RED : AMBER);
    cv.textCentered("Z", sx, y + 10, 2, INK);
  }
  cv.text("7:00", x, y - 30, 2, LILAC);
  cv.text("9 SNOOZES, ALL IN THE DREAM", x + 90, y - 30, 2, GREY);
  cv.text("9:47", x + w - 48, y - 30, 2, RED);
}

function stamp(cv, x, y, word, c) {
  const scale = 5;
  const w = cv.textW(word, scale) + 44;
  const h = 7 * scale + 30;
  for (let t = 0; t < 5; t++) {
    cv.rect(x + t, y + t, w - 2 * t, 3, c);
    cv.rect(x + t, y + h - 3 - t, w - 2 * t, 3, c);
    cv.rect(x + t, y + t, 3, h - 2 * t, c);
    cv.rect(x + w - 3 - t, y + t, 3, h - 2 * t, c);
  }
  cv.text(word, x + 22, y + 15, scale, c);
  return { w, h };
}

function stars(cv, seed, count, maxY) {
  for (let i = 0; i < count; i++) {
    const sx = 24 + ((i * 173 + seed) % 1232);
    const sy = 18 + ((i * 97 + seed * 3) % maxY);
    cv.rect(sx, sy, i % 4 === 0 ? 5 : 3, i % 4 === 0 ? 5 : 3, i % 5 === 0 ? AMBER : [110, 100, 170]);
  }
}

// ------------------------------------------------------------ screenshot 1
// Hero: the excuse, huge, with the accused clock ringing beside it.
function shotHero() {
  const cv = makeCanvas(1280, 800);
  cv.gradient(DAWN_TOP, DAWN_BOT);
  stars(cv, 41, 42, 300);
  cv.circle(1176, 84, 34, [240, 238, 214]); // moon, still on duty
  cv.circle(1158, 72, 30, DAWN_TOP);

  cv.text("7:00 AM - THE ALARM DID ITS JOB", 64, 48, 3, AMBER);
  cv.text("JUST IN THE WRONG REALITY", 64, 84, 3, GREY);

  // the excuse bubble
  cv.roundRect(64, 128, 1152, 482, 28, CREAM);
  for (let i = 0; i < 40; i++) cv.rect(150 + i, 610 + i, 56 - i, 2, CREAM);

  const lines = [
    [["SORRY, MY ", INK], ["7:00", RED], [" ALARM", INK]],
    [["RANG IN MY ", INK], ["DREAM,", TEAL]],
    [["SO I SNOOZED IT ", INK], ["9", RED]],
    [["TIMES, KEYNOTED MY", INK]],
    [["PILLOW FOR ", INK], ["20 MINUTES,", AMBER]],
    [["AND WOKE AT ", INK], ["9:47", RED], [" SURE", INK]],
    [["I'D ALREADY ", INK], ["ARRIVED.", TEAL]],
  ];
  let ly = 162;
  for (const segments of lines) {
    let lx = 112;
    for (const [s, c] of segments) lx += cv.text(s, lx, ly, 6, c);
    ly += 62;
  }

  // the accused, ringing inside the bubble's spare corner
  alarmClock(cv, 1032, 392, 118, 7, 0, RED);
  // ring arcs off both bells: it rang, just in the wrong reality
  cv.line(884, 262, 862, 232, 7, RED);
  cv.line(910, 238, 900, 204, 7, RED);
  cv.line(1180, 262, 1202, 232, 7, RED);
  cv.line(1154, 238, 1164, 204, 7, RED);
  cv.textCentered("EXHIBIT A", 1032, 548, 2, GREY);

  snoozeBar(cv, 64, 692, 760);
  stamp(cv, 872, 656, "IN DREAM", TEAL);
  return cv;
}

// ------------------------------------------------------------ screenshot 2
// Inside the dream: a 20-minute keynote, audience of one pillow.
function shotKeynote() {
  const cv = makeCanvas(1280, 800);
  cv.gradient(DAWN_TOP, DAWN_BOT);
  stars(cv, 97, 36, 240);
  cv.textCentered("INSIDE THE DREAM - 7:00 AM", 640, 44, 4, LILAC);

  // stage curtains
  for (let i = 0; i < 6; i++) {
    cv.rect(64 + i * 34, 104, 20, 470, i % 2 ? [122, 34, 66] : [148, 44, 80]);
    cv.rect(1012 + i * 34, 104, 20, 470, i % 2 ? [148, 44, 80] : [122, 34, 66]);
  }
  cv.rect(64, 104, 1152, 22, [148, 44, 80]);
  cv.rect(0, 574, 1280, 66, [30, 22, 66]); // stage floor

  // presentation screen with the talk title
  cv.roundRect(360, 150, 560, 252, 18, PAPER);
  cv.textCentered("KEYNOTE", 640, 182, 6, RED);
  cv.textCentered("SNOOZING:", 640, 242, 4, INK);
  cv.textCentered("A 9-PART SERIES", 640, 282, 4, INK);
  cv.textCentered("SLIDE 1 OF 214", 640, 340, 2, GREY);
  // slide bullets: nine snooze dots
  for (let i = 0; i < 9; i++) cv.circle(500 + i * 35, 378, 9, i < 8 ? AMBER : RED);

  // the speaker: pyjamas, pointer, total confidence
  cv.circle(300, 428, 34, [242, 198, 160]); // head
  // nightcap, because this keynote is happening in bed
  cv.circle(292, 402, 30, [122, 34, 66]);
  cv.circle(262, 384, 16, [122, 34, 66]);
  cv.circle(240, 398, 12, CREAM); // pompom
  cv.roundRect(262, 462, 76, 112, 18, TEAL); // pyjama top
  cv.line(330, 486, 408, 420, 12, TEAL); // pointing arm
  cv.line(408, 420, 452, 388, 5, AMBER); // pointer stick
  cv.line(278, 574, 268, 636, 14, [36, 60, 110]);
  cv.line(322, 574, 334, 636, 14, [36, 60, 110]);

  // podium + the entire audience
  cv.roundRect(880, 470, 120, 104, 10, [96, 62, 40]);
  cv.rect(868, 452, 144, 22, [122, 82, 52]);
  pillow(cv, 668, 478, 186, 96, CREAM, [232, 214, 180]);
  cv.textCentered("Z Z Z", 761, 512, 3, LILAC);
  cv.textCentered("THE AUDIENCE", 761, 592, 2, GREY);

  // stat row
  const stats = [
    ["9", "DREAM SNOOZES", AMBER],
    ["20 MIN", "OF KEYNOTE", TEAL],
    ["0", "ALARMS HEARD AWAKE", RED],
  ];
  stats.forEach(([big, small, c], i) => {
    const cx = 270 + i * 370;
    cv.textCentered(big, cx, 668, 6, c);
    cv.textCentered(small, cx, 722, 2, GREY);
  });
  return cv;
}

// ------------------------------------------------------------ screenshot 3
// The alarm log at 9:47: snoozed, keynoted, "arrived" — in that order.
function shotLog() {
  const cv = makeCanvas(1280, 800);
  cv.gradient(DAWN_TOP, DAWN_BOT);
  stars(cv, 13, 30, 220);

  const verbs = [["SNOOZED.", CREAM], ["KEYNOTED.", AMBER], ["ARRIVED?", RED]];
  verbs.forEach(([s, c], i) => cv.text(s, 72, 196 + i * 110, 7, c));
  cv.text("ONE OF THESE", 72, 548, 3, GREY);
  cv.text("DID NOT HAPPEN.", 72, 584, 3, GREY);
  alarmClock(cv, 210, 692, 52, 9, 47, RED);

  // phone panel with the alarm history
  cv.roundRect(560, 56, 640, 688, 28, DARK_PANEL);
  cv.text("ALARM LOG", 612, 92, 4, CREAM);
  cv.text("TODAY - NO JUDGEMENT (SOME)", 612, 132, 2, GREY);
  cv.rect(612, 166, 536, 3, [62, 52, 118]);

  const rows = [
    ["7:00", "ALARM RANG (IN DREAM)", AMBER],
    ["7:09", "SNOOZE 1 - DREAM", LILAC],
    ["7:18", "SNOOZE 2 - DREAM", LILAC],
    ["...", "SNOOZES 3-8 - DREAM", LILAC],
    ["8:12", "SNOOZE 9 - KEYNOTE", TEAL],
    ["9:47", "WOKE UP, ALREADY THERE", RED],
  ];
  rows.forEach(([time, label, c], i) => {
    const y = 196 + i * 62;
    cv.circle(640, y + 12, 10, c);
    cv.text(time, 672, y, 3, CREAM);
    cv.text(label, 792, y, 2, c);
    if (i < rows.length - 1) cv.rect(638, y + 28, 4, 34, [62, 52, 118]);
  });

  // verdict buttons
  cv.roundRect(612, 592, 252, 62, 14, TEAL);
  cv.textCentered("PUNCTUAL*", 738, 612, 3, INK);
  // (the asterisk is doing a lot of work in this excuse)
  cv.roundRect(888, 592, 252, 62, 14, [62, 52, 118]);
  cv.textCentered("ACTUALLY LATE", 1014, 612, 3, GREY);
  cv.text("*IN THE DREAM ONLY", 612, 676, 2, GREY);
  return cv;
}

// -------------------------------------------------------------------- run
function writeEntry() {
  // The judge reads /output/entry.txt. A copy also lands in ./out so the
  // repository carries the exact judged text; either one alone suffices.
  const targets = ["/output/entry.txt", path.join(__dirname, "out", "entry.txt")];
  let written = null;
  let lastErr = null;
  for (const target of targets) {
    try {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, LINE + "\n", "utf8");
      if (!written) written = target;
    } catch (err) {
      lastErr = err;
    }
  }
  if (!written) throw lastErr;
  return written;
}

function writeScreenshots() {
  const dir = path.join(__dirname, "screenshots");
  fs.mkdirSync(dir, { recursive: true });
  const shots = [
    ["01-the-excuse.png", shotHero()],
    ["02-dream-keynote.png", shotKeynote()],
    ["03-alarm-log.png", shotLog()],
  ];
  for (const [name, cv] of shots) fs.writeFileSync(path.join(dir, name), encodePng(cv));
  return shots.map(([name]) => name);
}

const entryPath = writeEntry();
let shotNames = [];
try {
  shotNames = writeScreenshots();
} catch (err) {
  // Screenshots are for the repository; never fail the judged entry for them.
  console.error("screenshot render skipped:", err.message);
}
console.log(LINE);
console.log(`(${LINE.length} chars) written to ${entryPath}`);
if (shotNames.length) console.log("screenshots:", shotNames.join(", "));

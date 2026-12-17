/* Stall geometry traced from "PV EXPO_2027 - Floor Plan" (image pixel coordinates).
 * Used to draw the interactive SVG floor plan. [x, y, w, h] */
const R = {};
const row = (nums, x0, x1, y, h) => { const w = (x1 - x0) / nums.length; nums.forEach((n, i) => (R[n] = [x0 + i * w, y, w, h])); };
const r = (n, x, y, w, h) => (R[n] = [x, y, w, h]);

// top row (3x3)
row([15, 16, 17, 18, 19], 247, 490, 368, 47);
row([20, 21, 22, 23], 506, 700, 368, 47);
row([24, 25, 26, 27, 28, 29, 30], 749, 1089, 368, 47);
row([31, 32, 33, 34, 35], 1105, 1348, 368, 47);
row([36, 37, 38, 39, 40, 41], 1365, 1656, 368, 47);
// left column
r(14, 197, 433, 49, 80); r(13, 197, 513, 49, 65); r(12, 197, 578, 49, 81); r(11, 197, 659, 49, 81);
r(10, 197, 740, 49, 80); r(9, 197, 820, 49, 83); r(8, 197, 903, 49, 97);
// bottom row
r(7, 279, 1000, 97, 48); r(6, 376, 1000, 97, 48);
r(5, 489, 1000, 115, 48); r(4, 604, 1000, 113, 48); r(3, 717, 1000, 129, 48); r(2, 846, 1000, 114, 48); r(1, 960, 1000, 129, 48);
row([47, 46, 45], 1349, 1494, 1000, 48);
row([44, 43, 42], 1510, 1656, 1000, 48);
// island blocks: column x positions
const L = [295, 538, 781, 1024, 1267], W = 97;
// upper blocks (6x4 on top, 6x5 below)
[[71, 72, 70, 73], [75, 76, 74, 77], [null, null, 78, 83], [85, 86, 84, 87], [89, 90, 88, 91]].forEach(([tl, tr, bl, br], i) => {
  if (tl) { r(tl, L[i], 465, W, 65); r(tr, L[i] + W, 465, W, 65); }
  r(bl, L[i], 530, W, 81); r(br, L[i] + W, 530, W, 81);
});
row([79, 80, 81, 82], 781, 975, 465, 65);
r(95, 1510, 465, 97, 49); r(93, 1510, 514, 48.5, 49); r(94, 1558.5, 514, 48.5, 49); r(92, 1510, 563, 97, 48);
// lower blocks
r(69, 295, 660, W, 65); r(66, 392, 660, W, 65); r(68, 295, 725, W, 226); r(67, 392, 725, W, 226);
[[65, 62, 64, 63], [61, 58, 60, 59], [57, 54, 56, 55], [53, 50, 52, 51]].forEach(([tl, tr, bl, br], k) => {
  const x = L[k + 1];
  r(tl, x, 660, W, 48); r(tr, x + W, 660, W, 48); r(bl, x, 708, W, 243); r(br, x + W, 708, W, 243);
});
r(49, 1510, 660, 97, 146); r(48, 1510, 806, 97, 145);

const FIXTURES = [
  { label: 'FOOD COURT', x: 1656, y: 368, w: 130, h: 292, kind: 'food' },
  { label: 'CONFERENCE ROOM', x: 1656, y: 660, w: 130, h: 388, kind: 'conf' },
  { label: 'TOILET', x: 662, y: 318, w: 119, h: 37, kind: 'util' },
];
const HALL = { x: 187, y: 355, w: 1615, h: 710 };
const ENTRY = { label: 'Foyer · Main Entry', x: 1157, y: 1065, w: 248, h: 70 };

/** Wrap a company name to fit a w x h box: returns { size, lines } with the largest font that fits. */
function fit(text, w, h, max = 13, min = 4) {
  const words = String(text || '').replace(/([(\/])/g, ' $1').replace(/([,)])(?=\S)/g, '$1 ').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  for (let fs = max; fs >= min; fs -= 0.5) {
    const per = Math.max(1, Math.floor(w / (fs * 0.62)));
    if (fs > min && words.some((wd) => wd.length > per)) continue; // prefer whole words; split only at the smallest size
    const lines = [];
    for (const wd of words) {
      const parts = wd.match(new RegExp(`.{1,${per}}`, 'g'));
      const first = parts.shift();
      const i = lines.length - 1;
      if (i >= 0 && (lines[i] + ' ' + first).length <= per) lines[i] += ' ' + first; else lines.push(first);
      lines.push(...parts);
    }
    if (lines.length * fs * 1.15 <= h) return { size: fs, lines };
  }
  const per = Math.max(1, Math.floor(w / (min * 0.62))), n = Math.max(1, Math.floor(h / (min * 1.15)));
  const flat = words.join(' ');
  const lines = [];
  for (let i = 0; i < n; i++) lines.push(flat.slice(i * per, (i + 1) * per));
  if (flat.length > per * n) lines[n - 1] = lines[n - 1].slice(0, -1) + '…';
  return { size: min, lines: lines.filter(Boolean) };
}

module.exports = { RECTS: R, FIXTURES, HALL, ENTRY, fit };

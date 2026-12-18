import { SITE_ORIGIN } from '../seo/seo-content.js';
import { historyScale } from './ipo-history-model.js';
import { ipoShareReport } from './ipo-share-model.js';

// Use the same printable paper, ink and contrast as Hold's quarterly poster.
const paper = '#f7f6f0', ink = '#172636', gold = '#e6c267', muted = '#606970';
const line = '#d8dad7', surface = '#eeece2', blue = '#3e6d96', red = '#bd4f50', green = '#23745b';
const W = 1080, left = 48, right = W - left, inner = right - left;
const colorOf = n => n > 0 ? green : n < 0 ? red : ink;

async function artwork(name) {
  const image = new Image();
  image.src = '/wiseticks/brand/' + name;
  await image.decode();
  return image;
}

function drawTrend(c, text, rule, top, { mode, points, focus }) {
  const { min, max, ticks } = historyScale(points, mode);
  const first = points[0], last = points.at(-1);
  const x = p => first === last ? W / 2 : left + 124 + (p.index - first.index) / (last.index - first.index) * (inner - 144);
  const y = n => top + 24 + (max - n) / (max - min) * 258;
  const byIssue = mode === 'gain';
  for (const n of ticks) {
    rule(left + 103, right, y(n), n ? line : muted);
    text(n + '%', left + 90, y(n), 94, 21, muted, 500, 'right');
  }
  const selected = focus;
  if (selected) {
    c.fillStyle = gold + '52';
    c.fillRect(x(selected) - 10, y(max), 20, y(min) - y(max));
  }
  c.lineWidth = 5;
  c.lineJoin = 'round';
  c.strokeStyle = blue;
  c.beginPath();
  points.forEach((p, i) => {
    if (byIssue) {
      c.fillStyle = colorOf(p.gain);
      const h = Math.max(2, Math.abs(y(0) - y(p.gain)));
      c.fillRect(x(p) - 7, Math.min(y(0), y(p.gain)), 14, h);
    } else if (!i || p.index - points[i-1].index > 1) c.moveTo(x(p), y(p[mode]));
    else c.lineTo(x(p), y(p[mode]));
  });
  c.stroke();
  points.forEach(p => {
    if (byIssue && p !== selected) return;
    c.fillStyle = p === selected ? gold : p[mode] < 0 ? red : blue;
    c.beginPath();
    c.arc(x(p), y(p[mode]), p === selected ? 10 : 6, 0, Math.PI * 2);
    c.fill();
  });
  // Skip close labels, never collapsing missing months into a continuous line.
  let previous = -Infinity;
  for (const p of points) {
    if (p !== first && p !== last && (x(p) - previous < 180 || x(last) - x(p) < 180)) continue;
    const align = p === last ? 'right' : p === first ? 'left' : 'center';
    text(byIssue ? p.record.symbol : p.date, x(p), y(min) + 34, 172, 22, muted, 550, align);
    previous = x(p);
  }
}

export async function renderIpoPoster(view) {
  const report = ipoShareReport(view);
  const [icon, wordmark, signature] = await Promise.all([
    artwork('wiseticks-icon.svg'), artwork('wiseticks-wordmark.svg'), artwork('wise-invest-signature.png'),
    document.fonts?.load('700 32px "HoldPosterInter"').catch(() => {}),
  ]);
  const canvas = document.createElement('canvas');
  const c = canvas.getContext('2d');
  const font = (size, weight) => {
    c.font = weight + ' ' + size + 'px HoldPosterInter, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
  };
  const measure = text => c.measureText(text).width;
  function lines(value, width, size, weight, limit = 3) {
    font(size, weight);
    const out = [];
    let current = '';
    for (const part of value.split(/([A-Za-z0-9./%+-]+|\s+)/u)) {
      if (!part) continue;
      const pieces = measure(part) <= width && /^[\x20-\x7e]+$/.test(part) ? [part] : [...part];
      for (const piece of pieces) {
        if (current && measure(current + piece) > width) {
          if (out.length + 1 === limit) {
            while (measure(current + '…') > width) current = current.slice(0, -1);
            return [...out, current.trimEnd() + '…'];
          }
          out.push(current.trimEnd());
          current = '';
        }
        current += current ? piece : piece.trimStart();
      }
    }
    if (current) out.push(current.trimEnd());
    return out;
  }
  function text(value, x, y, width, size = 28, color = ink, weight = 600, align = 'left') {
    font(size, weight);
    c.fillStyle = color;
    c.textAlign = align;
    c.fillText(String(value), x, y, width);
  }
  function rect(x, y, width, height, color) {
    c.fillStyle = color;
    c.fillRect(x, y, width, height);
  }
  const rule = (x, end, y, color = line) => rect(x, y, end - x, 2, color);

  // Compute the exact height before allocating the PNG, including long issuer
  // names and multi-source notes. Keep memory proportional to the actual image.
  font(62, 800);
  const titleSize = measure(report.title) < inner * 1.2 ? Math.min(62, Math.floor(62 * inner / measure(report.title))) : 62;
  const titles = lines(report.title, inner, titleSize, 800);
  const notes = report.notes.flatMap(n => lines(n, inner, 23, 450, 4));
  const names = new Map();
  for (const section of report.sections) {
    for (const [first] of section.rows || []) {
      if (first?.caption) names.set(first, lines(first.text, inner * section.widths[0] / 100 - 20, 27, 700, 2));
    }
  }
  const rowHeight = row => names.get(row[0])?.length > 1 ? 120 : row.some(v => v?.caption || v?.bar != null) ? 88 : 65;
  const weekHeight = report.week ? 168 : 0;
  const ribbon = 254 + titles.length * 76;
  const content = ribbon + 160 + weekHeight;
  const sectionHeight = s => 90 + (s.headers ? 52 : 0) + (s.chart ? 405 : 0)
    + (s.rows || []).reduce((sum, row) => sum + rowHeight(row), 0);
  const end = content + report.sections.reduce((sum, s) => sum + sectionHeight(s), 0);
  const footer = end + 64 + notes.length * 34;
  canvas.width = W;
  canvas.height = footer + 127;
  c.textBaseline = 'middle';
  rect(0, 0, W, canvas.height, paper);
  c.drawImage(icon, left, 29, 49, 49);
  c.drawImage(wordmark, left + 62, 33, 242, 42);
  const signatureHeight = 174 * signature.naturalHeight / signature.naturalWidth;
  c.save();
  c.beginPath();
  c.roundRect(right - 174, 30, 174, signatureHeight, signatureHeight * 0.2);
  c.clip();
  c.drawImage(signature, right - 174, 30, 174, signatureHeight);
  c.restore();
  rule(left, right, 102, ink);
  font(26, 700);
  rect(left, 130, measure(report.badge) + 34, 46, gold);
  text(report.badge, left + 17, 153, 580, 26, ink, 700);
  text('新股研究', right, 153, 280, 27, muted, 650, 'right');
  titles.forEach((title, i) => text(title, left, 230 + 76 * i, inner, titleSize, ink, 800));
  text(report.subtitle, left, ribbon - 45, inner, 30, muted, 550);

  rect(0, ribbon, W, 160, ink);
  const column = 1020 / report.stats.length;
  report.stats.forEach(([label, value], i) => {
    const x = 30 + column * i;
    if (i) rect(x, ribbon + 29, 2, 102, '#526171');
    text(value, x + 22, ribbon + 61, column - 47, report.stats.length > 2 ? 52 : 60, gold, 780);
    text(label, x + 22, ribbon + 121, column - 47, 26, paper, 570);
  });

  report.week?.forEach(({ label, day, count, selected }, i) => {
    const width = (inner + 12) / 7, x = left + width * i;
    rect(x, ribbon + 193, width - 12, 135, selected ? gold : surface);
    const center = x + (width - 12) / 2;
    text(label, center, ribbon + 221, 110, 23, ink, 600, 'center');
    text(day, center, ribbon + 259, 110, 28, ink, 750, 'center');
    text(count + ' 项', center, ribbon + 299, 110, 23, count ? ink : muted, 550, 'center');
  });

  let y = content;
  for (const section of report.sections) {
    font(34, 740);
    const titleWidth = Math.min(540, measure(section.title));
    text(section.title, left, y + 51, 540, 34, ink, 740);
    const maxAside = inner - titleWidth - 80;
    font(24, 500);
    const asideWidth = section.aside ? Math.min(maxAside, measure(section.aside)) : 0;
    rule(left + titleWidth + 22, right - asideWidth - (asideWidth ? 22 : 0), y + 51, muted);
    if (section.aside) text(section.aside, right, y + 51, maxAside, 24, muted, 500, 'right');
    y += 90;
    if (section.chart) {
      drawTrend(c, text, rule, y, section.chart);
      rect(left, y + 352, inner, 52, surface);
      rect(left, y + 352, 9, 52, gold);
      text(section.chart.caption, left + 24, y + 378, inner - 44, 25);
      y += 405;
      continue;
    }
    const widths = section.widths || [38, 62];
    function rowCells(cells, height, header = false) {
      let start = left;
      cells.forEach((cell, i) => {
        const w = inner * widths[i] / 100;
        const x = i ? start + w - 10 : start + 10;
        const align = i ? 'right' : 'left';
        const { text: value, caption, delta, bar } = typeof cell === 'object' ? cell : { text: cell };
        const center = y + height / 2;
        const size = header ? 22 : 27;
        const color = header ? muted : colorOf(delta);
        if (caption) {
          names.get(cell).forEach((name, j) => text(name, x, y + 30 + j * 32, w - 20, size, ink, 700, align));
          text(caption, x, y + height - 25, w - 20, 21, muted, 500, align);
        } else {
          text(value, x, center - (bar != null ? 11 : 0), w - 20, size, color, header ? 550 : 640, align);
        }
        if (bar != null) {
          rect(start + 10, center + 15, w - 20, 8, '#dce2e4');
          rect(start + 10, center + 15, (w - 20) * bar, 8, delta ? color : blue);
        }
        start += w;
      });
      y += height;
    }
    if (section.headers) {
      rect(left, y, inner, 52, surface);
      rowCells(section.headers, 52, true);
    }
    for (const row of section.rows) {
      rowCells(row, rowHeight(row));
      rule(left, right, y);
    }
  }
  notes.forEach((note, i) => text(note, left, end + 49 + 34 * i, inner, 23, muted, 450));
  rule(left, right, footer, ink);
  text('WiseTicks  /  IPO', left, footer + 43, 405, 30, ink, 800);
  text('公开资料整理，仅供参考', left, footer + 84, 420, 22, muted, 500);
  text('WiseInvest  ·  @WiseInvest513', right, footer + 43, 565, 25, ink, 700, 'right');
  text(new URL(SITE_ORIGIN).hostname + '/ipo', right, footer + 82, 565, 23, ink, 580, 'right');
  rect(right - 224, footer + 103, 224, 4, gold);
  return canvas;
}

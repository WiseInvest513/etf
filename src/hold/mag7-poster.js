import authorAvatar from './assets/wise-author.jpg';
import {SITE_ORIGIN} from '../seo/seo-content.js';
const site = {authorAvatar, author:'WiseInvest · @WiseInvest513', host:new URL(SITE_ORIGIN).host};

function loadAuthor() {
  return new Promise((resolve) => {
    const image = new Image();
    const finish = (value) => { clearTimeout(timer); image.onload = image.onerror = null; resolve(value); };
    const timer = setTimeout(() => finish(null), 4000);
    image.onload = () => finish(image);
    image.onerror = () => finish(null);
    image.src = site.authorAvatar;
  });
}

// Export the visible filter, ordering and metric from the same static 13F snapshot.
export async function createMag7Poster({ rows, columns, mode, query, sort }) {
  const [author] = await Promise.all([loadAuthor(), document.fonts?.load('700 30px "HoldPosterInter"'), document.fonts?.ready]);
  const canvas = document.createElement("canvas");
  const width = 1440, left = 48, firstWidth = 300, cellWidth = (width - left * 2 - firstWidth) / 7;
  const top = 282, rowHeight = 73, tableBottom = top + rows.length * rowHeight;
  canvas.width = width;
  canvas.height = tableBottom + 280;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable");
  const p = { paper: "#f7f6f0", ink: "#172636", muted: "#6b7177", gold: "#e6c267", line: "#d8dad7", green: "#23745b", red: "#bd4f50", surface: "#eeece2" };
  function text(value, x, y, size = 23, color = p.ink, weight = 400, align = "left", maxWidth) {
    let label = String(value ?? "—");
    const font = n => `${weight} ${n}px HoldPosterInter, -apple-system, "PingFang SC", sans-serif`;
    ctx.font = font(size);
    while (maxWidth && size > 17 && ctx.measureText(label).width > maxWidth) ctx.font = font(--size);
    if (maxWidth && ctx.measureText(label).width > maxWidth) {
      while (label.length && ctx.measureText(label + "…").width > maxWidth) label = label.slice(0, -1);
      label += "…";
    }
    ctx.fillStyle = color; ctx.textAlign = align; ctx.fillText(label, x, y);
  }
  function rect(x, y, w, h, color) { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); }
  function line(y, color = p.line) { rect(left, y, width - left * 2, 1.5, color); }
  rect(0, 0, width, canvas.height, p.paper);
  text("WiseTicks", left, 62, 37, p.ink, 800);
  rect(left, 73, 64, 5, p.gold);
  text("季度持仓研究", width - left, 60, 24, p.ink, 600, "right");
  line(95, p.ink);
  text("谁在持有七巨头？", left, 162, 46, p.ink, 750);
  const metric = mode === "weight" ? "本季仓位" : "持股数量变化";
  const periods = [...new Set(rows.map((row) => `${row.previousQuarter} → ${row.currentQuarter}`))];
  text(`${metric} · ${periods.length === 1 ? periods[0] : "报告期见各行"} · ${rows.length} 家跟踪主体`, left, 203, 23, p.muted);
  text(`${query.trim() ? `筛选：${query.trim()} · ` : ""}按 ${sort === "GOOGL" ? "Alphabet" : sort} 本季仓位排序`, width - left, 203, 19, p.muted, 400, "right", 475);
  rect(left, 234, width - left * 2, 48, p.ink);
  text("机构 / 人物", left + 14, 265, 21, "#f7f6f0", 600);
  columns.forEach((ticker, i) => text(ticker, left + firstWidth + cellWidth * (i + .5), 265, ticker.includes("+") ? 17 : 21, "#f7f6f0", 650, "center"));
  rows.forEach((row, index) => {
    const y = top + rowHeight * index;
    if (index % 2 === 1) rect(left, y, width - left * 2, rowHeight, p.surface);
    text(row.name, left + 14, y + 30, 23, p.ink, 650, "left", firstWidth - 28);
    text(row.person || `${row.previousQuarter} → ${row.currentQuarter}`, left + 14, y + 55, 16, p.muted, 400, "left", firstWidth - 28);
    row.cells.forEach((cell, i) => {
      const x = left + firstWidth + cellWidth * i;
      let color = p.ink;
      if (mode === "weight" && cell.weight > 0) rect(x + 5, y + 12, cellWidth - 10, rowHeight - 24, `rgba(169,137,75,${Math.min(.5, .05 + cell.weight / 100)})`);
      if (mode === "change") color = cell.state === "disclosed" || cell.state === "omitted" ? p.muted : cell.change > 0 || cell.state === "new" ? p.green : cell.change < 0 || cell.state === "exit" ? p.red : p.muted;
      text(cell.text, x + cellWidth / 2, y + 44, 23, color, 550, "center", cellWidth - 12);
    });
    line(y + rowHeight);
  });
  text("来源：SEC 13F · 本站已取得的机构申报样本，不代表全市场。", left, tableBottom + 40, 20, p.muted);
  text("仓位以机构股票 / ETF 申报市值为分母，不含期权，不是该公司股权比例。", left, tableBottom + 70, 19, p.muted);
  text("Alphabet 两类股份合并，数量变化未调整公司行动。— 表示无持仓或无可比基数，缺报告表示尚未取得申报。", left, tableBottom + 99, 18, p.muted);
  text(`保密披露差异标为新披露或未再披露。完整申报与来源 ${site.host}/hold/mag7`, left, tableBottom + 128, 18, p.muted);
  const signatureY = canvas.height - 78;
  line(signatureY - 45, p.ink);
  text("WiseTicks", left, signatureY, 30, p.ink, 800);
  text("季度持仓研究", left, signatureY + 32, 20, p.muted);
  const signatureRight = width - left - 115;
  text(`作者：${site.author}`, signatureRight, signatureY, 23, p.ink, 650, "right");
  text(site.host, signatureRight, signatureY + 32, 23, p.ink, 600, "right");
  rect(signatureRight - 215, signatureY + 44, 215, 4, p.gold);
  if (author) {
    const x = width - left - 48;
    ctx.save(); ctx.beginPath(); ctx.arc(x, signatureY + 4, 46, 0, Math.PI * 2); ctx.clip();
    ctx.drawImage(author, x - 46, signatureY - 42, 92, 92); ctx.restore();
    ctx.strokeStyle = p.gold; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, signatureY + 4, 48, 0, Math.PI * 2); ctx.stroke();
  }
  return canvas;
}

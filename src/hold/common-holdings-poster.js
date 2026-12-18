// Native common-holdings ranking and single-security posters from Wise HOLD.
import authorAvatar from './assets/wise-author.jpg';
import {SITE_ORIGIN} from '../seo/seo-content.js';
const site={authorAvatar,author:'WiseInvest · @WiseInvest513',host:new URL(SITE_ORIGIN).host};

const palette = {
  paper: "#f7f6f0", ink: "#172636", muted: "#6b7177", gold: "#e6c267",
  bronze: "#9a7b42", line: "#d8dad7", surface: "#eeece2", track: "#e1e6e8",
  green: "#23745b", red: "#bd4f50",
};

function loadPortrait(src) {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const image = new Image();
    const done = (result) => {
      clearTimeout(timer);
      image.onload = image.onerror = null;
      resolve(result);
    };
    const timer = setTimeout(() => done(null), 4000);
    image.crossOrigin = "anonymous";
    image.onload = () => done(image);
    image.onerror = () => done(null);
    image.src = src;
  });
}

// The caller freezes the displayed selection and ordering at the time of export.
// All values originate from the same common-holdings snapshot as the page.
export async function createCommonHoldingsPoster(snapshot) {
  const isStock = snapshot.mode === "stock";
  const stock = snapshot.stock;
  const rows = isStock ? stock?.holders || [] : snapshot.rows || [];
  if (!rows.length) throw new Error("No common holdings to export");
  const portraits = isStock ? rows.map((holder) => loadPortrait(holder.avatar)) : [];
  const [author, images] = await Promise.all([
    loadPortrait(site.authorAvatar), Promise.all(portraits),
    document.fonts?.load('700 30px "HoldPosterInter"').catch(()=>{}), document.fonts?.ready,
  ]);
  const canvas = document.createElement("canvas");
  const width = 1080, left = 48, right = width - left;
  const rowHeight = isStock ? 104 : 96;
  const tableTop = 562;
  const tableBottom = tableTop + rows.length * rowHeight;
  canvas.width = width;
  canvas.height = tableBottom + 322;
  const c = canvas.getContext("2d");
  if (!c) throw new Error("Canvas is unavailable");
  const p = palette;
  function text(value, x, y, size = 25, color = p.ink, weight = 400, align = "left", maxWidth, minSize = size) {
    let label = String(value ?? "—");
    const font = () => { c.font = `${weight} ${size}px HoldPosterInter, -apple-system, "PingFang SC", sans-serif`; };
    font();
    if (maxWidth) {
      while (size > minSize && c.measureText(label).width > maxWidth) { size--; font(); }
      if (c.measureText(label).width > maxWidth) {
        while (label.length && c.measureText(label + "…").width > maxWidth) label = label.slice(0, -1);
        label += "…";
      }
    }
    c.fillStyle = color; c.textAlign = align; c.fillText(label, x, y);
  }
  function rect(x, y, w, h, color, radius = 0) {
    c.fillStyle = color; c.beginPath(); c.roundRect(x, y, Math.max(0, w), h, radius); c.fill();
  }
  function line(y, color = p.line) { rect(left, y, width - left * 2, 1.5, color); }
  function portrait(image, x, y, diameter, holder = {}) {
    c.save(); c.beginPath(); c.arc(x + diameter / 2, y + diameter / 2, diameter / 2, 0, Math.PI * 2); c.clip();
    if (image) {
      const scale = Math.max(diameter / image.naturalWidth, diameter / image.naturalHeight) * (holder.avatarScale || 1);
      const dw = image.naturalWidth * scale, dh = image.naturalHeight * scale;
      const [px, py] = holder.avatarPosition || [.5, .5];
      c.drawImage(image, x + (diameter - dw) * px, y + (diameter - dh) * py, dw, dh);
    } else {
      rect(x, y, diameter, diameter, holder.color || p.ink);
      text(holder.initials || holder.name?.slice(0, 1) || "W", x + diameter / 2, y + diameter * .64, diameter * .37, "#ffffff", 650, "center", diameter - 8);
    }
    c.restore();
  }
  function stat(value, label, x, valueSize = 54) {
    text(value, x, 374, valueSize, p.gold, 750, "left", 280, 34);
    text(label, x, 414, 24, p.paper, 500, "left", 280);
  }
  const maxWeight = isStock ? Math.max(...rows.map((holder) => holder.weight), 0) : 0;
  const quarter = snapshot.quarter || "季度披露";
  const top = snapshot.scope === "top";
  const single = snapshot.selectedNames.length === 1;
  const scope = snapshot.selectedNames.length ? `已选 ${snapshot.totalFunds} 家机构 · ${snapshot.selectedNames.join("、")}` : `${snapshot.totalFunds} 家追踪机构 · ${snapshot.reportedFunds} 家已披露`;
  rect(0, 0, width, canvas.height, p.paper);
  text("WISE HOLD", left, 61, 37, p.ink, 800);
  rect(left, 72, 64, 5, p.gold);
  text("季度持仓研究", right, 59, 24, p.ink, 600, "right");
  line(94, p.ink);
  text(quarter, left, 146, 26, p.bronze, 700);
  if (isStock) {
    text(stock.name, left, 223, 64, p.ink, 800, "left", 984, 34);
    text(`${stock.ticker}  ·  ${single ? "机构仓位与数量变化" : top ? "哪些机构在重仓？" : "哪些机构持有这只证券？"}`, left, 273, 31, p.muted, 550, "left", 984, 25);
  } else {
    text(single ? "机构持仓榜" : "共同持仓榜", left, 223, 68, p.ink, 800);
    text(single ? snapshot.selectedNames[0] : top ? "哪些股票同时进入多家机构的前十持仓？" : "哪些公司被多家机构同时持有？", left, 273, 30, p.muted, 450, "left", 984, 24);
  }
  rect(0, 307, width, 140, p.ink);
  rect(375, 333, 1, 91, "#53606c"); rect(718, 333, 1, 91, "#53606c");
  if (isStock) {
    stat(`${stock.count} 家`, top ? "重仓机构" : "持有机构", left);
    stat(`${stock.newCount} 家`, "本季新建仓", 415);
    stat(`${maxWeight.toFixed(2)}%`, "样本中最高仓位", 758, 49);
  } else {
    stat(`${snapshot.reportedFunds} 家`, "已披露机构", left);
    stat(`${snapshot.filteredCount} 个`, "符合筛选的标的", 415);
    stat(`${rows.length} 项`, "本图展示", 758);
  }
  text(isStock ? "机构持仓明细" : single ? "持仓排名" : "共同持仓排名", left, 494, 29, p.ink, 700);
  text(isStock ? "按本季仓位由高到低" : `${snapshot.sort === "new" ? "新建仓最多" : "持有机构最多"} · 前 ${rows.length} / ${snapshot.filteredCount} 项`, right, 494, 22, p.muted, 450, "right", 650);
  rect(left, 517, right - left, 45, p.surface, 6);
  if (isStock) {
    text("机构", left + 14, 547, 23, p.muted, 500);
    text("当前仓位", 852, 547, 23, p.muted, 500, "right");
    text("股数变化", right - 14, 547, 23, p.muted, 500, "right");
    rows.forEach((holder, index) => {
      const y = tableTop + rowHeight * index;
      if (index === 0) rect(left, y, right - left, rowHeight, "#f0ebdd");
      portrait(images[index], left + 12, y + 22, 60, holder);
      text(holder.name, 135, y + 43, 30, p.ink, 650, "left", 354, 23);
      text(holder.manager || "13F 申报机构", 135, y + 75, 20, p.muted, 400, "left", 354);
      rect(516, y + 45, 203, 12, p.track, 6);
      if (holder.weight > 0 && maxWeight > 0) rect(516, y + 45, Math.max(3, holder.weight / maxWeight * 203), 12, p.bronze, 6);
      text(`${holder.weight.toFixed(2)}%`, 852, y + 61, 29, p.ink, 650, "right", 126, 24);
      const change = holder.change || { text: "待对比", tone: "" };
      text(change.text, right - 14, y + 61, 27, change.tone === "up" ? p.green : change.tone === "down" ? p.red : p.muted, 650, "right", 148, 21);
      line(y + rowHeight);
    });
  } else {
    text("公司 / 证券", 119, 547, 23, p.muted, 500);
    text(top ? "重仓机构" : "持有机构", 625, 547, 23, p.muted, 500, "center");
    text("最高仓位机构", 746, 547, 23, p.muted, 500);
    rows.forEach((row, index) => {
      const y = tableTop + rowHeight * index;
      if (index < 3) rect(left, y, right - left, rowHeight, "#f0ebdd");
      text(String(index + 1).padStart(2, "0"), left + 12, y + 54, 27, index < 3 ? p.bronze : p.muted, 650);
      text(row.name, 119, y + 40, 31, p.ink, 650, "left", 405, 24);
      text(row.ticker, 119, y + 71, 22, p.muted, 450, "left", 405);
      text(`${row.count} 家`, 625, y + 41, 32, p.ink, 750, "center");
      text(`新建 ${row.newCount} 家`, 625, y + 73, 21, row.newCount > 0 ? p.green : p.muted, 550, "center");
      const largest = row.holders[0];
      text(largest?.name || "—", 746, y + 38, 26, p.ink, 600, "left", 274, 21);
      text(largest ? `${largest.weight.toFixed(2)}%` : "—", 746, y + 72, 29, p.bronze, 700);
      line(y + rowHeight);
    });
  }
  const noteY = tableBottom + 38;
  const filter = !isStock && snapshot.query?.trim() ? ` · 搜索  ${snapshot.query.trim()}` : "";
  text(`${scope}${filter}`, left, noteY, 22, p.muted, 450, "left", 984, 19);
  text(`SEC 13F · 持仓截至 ${snapshot.reportDate || quarter} · ${top ? "仅统计各机构前十股票 / ETF。" : "统计已核对代码的全部股票 / ETF。"}`, left, noteY + 32, 21, p.muted, 400, "left", 984, 18);
  text(isStock ? `仓位占该机构股票 / ETF 申报市值。股数变化对比 ${snapshot.previousQuarter}。` : "最高仓位为表内样本机构的持仓权重。同一发行人的不同类别股份分别统计。", left, noteY + 64, 21, p.muted, 400, "left", 984, 18);
  text("统计范围仅限所选机构的申报样本。股数变化未调整拆股等公司行动。", left, noteY + 96, 20, p.muted, 400, "left", 984, 18);
  text(`完整数据与原始申报  ${site.host}/hold/common`, left, noteY + 128, 20, p.muted, 400, "left", 984, 18);
  const signatureY = canvas.height - 79;
  line(signatureY - 43, p.ink);
  text("WiseTicks", left, signatureY, 31, p.ink, 800);
  text("季度持仓研究", left, signatureY + 34, 20, p.muted);
  const signatureRight = right - 116;
  text(`作者  ${site.author}`, signatureRight, signatureY, 23, p.ink, 650, "right", 550, 21);
  text(`${site.host}/hold/common`, signatureRight, signatureY + 34, 23, p.ink, 600, "right");
  rect(signatureRight - 215, signatureY + 45, 215, 4, p.gold);
  portrait(author, right - 94, signatureY - 42, 92, { initials: "W", color: p.ink });
  c.strokeStyle = p.gold; c.lineWidth = 2; c.beginPath(); c.arc(right - 48, signatureY + 4, 48, 0, Math.PI * 2); c.stroke();
  return canvas;
}

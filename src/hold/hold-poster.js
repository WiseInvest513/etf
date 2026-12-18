// Wise HOLD native research card. Keep the printable palette separate from UI theme.
import * as H from "./holdings-model.js";
import authorAvatar from "./assets/wise-author.jpg";

const palette = {
  paper: "#f7f6f0", ink: "#172636", muted: "#6b7177", gold: "#e6c267",
  line: "#d8dad7", blue: "#3e6d96", track: "#e1e6e8",
  red: "#bd4f50", green: "#23745b", softRed: "#f5e7e5", surface: "#eeece2",
};
const kindLabels = {
  STOCK: "股票 / ETF", CALL: "CALL", PUT: "PUT", WARRANT: "权证 / 权利",
  PRN: "本金类", ALL: "全部证券",
};

function quantity(n) {
  if (n == null) return "—";
  if (Math.abs(n) >= 1e8) return (n / 1e8).toFixed(2) + "亿";
  if (Math.abs(n) >= 1e4) return (n / 1e4).toFixed(2) + "万";
  return n.toLocaleString("zh-CN");
}
function changeColor(state) {
  if (["decrease", "exit"].includes(state)) return palette.red;
  if (["increase", "new"].includes(state)) return palette.green;
  return palette.muted;
}
function changeLabel(row) {
  if (row.state === "unchanged") return row.shareType === "PRN" ? "数量不变" : "股数不变";
  return ["increase", "decrease"].includes(row.state)
    ? H.pct(row.shareChangePct) : H.labels[row.state] || "待对比";
}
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

// Draw from report data, never from generated mockup text or the paginated table.
export async function createPoster(report, url) {
  const { fund, stats, kind } = report;
  if (!fund.current) throw new Error("Missing current report");
  const author = fund.attribution?.author || 'WiseInvest · @WiseInvest513';
  const quantityTitle = ['PRN','ALL'].includes(kind) ? '数量变化' : '股数变化';
  const rows = report.top.slice(0, 10);
  const highlights = (report.highlights || []).slice(0, 3);
  const [portrait, authorPortrait] = await Promise.all([
    loadPortrait(fund.profile.avatar),
    loadPortrait(authorAvatar),
    document.fonts?.load('700 32px "HoldPosterInter"').catch(() => {}),
    document.fonts?.ready,
  ]);
  const canvas = document.createElement("canvas");
  const width = 1080, rowHeight = 68, tableTop = 969;
  const tableBottom = tableTop + Math.max(1, rows.length) * rowHeight;
  const activityTop = tableBottom + 25;
  const comparable = Boolean(fund.current && fund.previous);
  const confidential = fund.current.confidential || fund.previous?.confidential;
  const activityGroups = [
    { key: "new", label: "新建", color: palette.green },
    { key: "increase", label: "增持", color: palette.green },
    { key: "decrease", label: "减持", color: palette.red },
    { key: "exit", label: "退出", color: palette.red },
    ...(confidential ? [
      { key: "disclosed", label: "新披露", color: palette.muted },
      { key: "omitted", label: "未再披露", color: palette.muted },
    ] : []),
  ].map((group) => ({ ...group, ...(report.outsideTopActivity?.[group.key] || { count: null, rows: [] }) }));
  const outsideCount = activityGroups.reduce((sum, group) => sum + (group.count || 0), 0);
  const shownGroups = activityGroups.filter((group) => group.rows.length);
  const groupsHeight = shownGroups.reduce((sum, group) => sum + 58 + group.rows.length * 70 + (group.count > group.rows.length ? 34 : 0) + 16, 0);
  const sources = fund.current?.sources?.map((s) => s.accession).join(" / ") || "待补充";
  const sourceLines = Math.max(1, Math.ceil(sources.length / 80));
  const footerTop = activityTop + 183 + (groupsHeight || 38) + 40;
  canvas.width = width;
  canvas.height = footerTop + 249 + (sourceLines - 1) * 24 + (fund.profile.avatarSource?.license ? 28 : 0);
  const c = canvas.getContext("2d");
  if (!c) throw new Error("Canvas is unavailable");
  const p = palette;
  function text(value, x, y, size = 25, color = p.ink, weight = 400, align = "left") {
    c.font = `${weight} ${size}px HoldPosterInter, -apple-system, "PingFang SC", sans-serif`;
    c.fillStyle = color;
    c.textAlign = align;
    c.fillText(String(value), x, y);
  }
  function fit(value, x, y, maxWidth, size = 25, color = p.ink, weight = 400, align = "left", minSize = 18) {
    value = String(value ?? "—");
    while (size > minSize) {
      c.font = `${weight} ${size}px HoldPosterInter, -apple-system, "PingFang SC", sans-serif`;
      if (c.measureText(value).width <= maxWidth) break;
      size--;
    }
    c.font = `${weight} ${size}px HoldPosterInter, -apple-system, "PingFang SC", sans-serif`;
    if (c.measureText(value).width > maxWidth) {
      while (value.length && c.measureText(value + "…").width > maxWidth) value = value.slice(0, -1);
      value += "…";
    }
    text(value, x, y, size, color, weight, align);
  }
  function wrap(value, x, y, maxWidth, size, color, maxLines = 2, lineHeight = size * 1.5) {
    c.font = `400 ${size}px HoldPosterInter, -apple-system, "PingFang SC", sans-serif`;
    const chars = Array.from(String(value || ""));
    let line = "", index = 0;
    for (let i = 0; i < chars.length; i++) {
      if (c.measureText(line + chars[i]).width > maxWidth) {
        if (index === maxLines - 1) { fit(line + chars.slice(i).join(""), x, y + index * lineHeight, maxWidth, size, color, 400, "left", size); return; }
        text(line, x, y + index * lineHeight, size, color);
        line = ""; index++;
      }
      line += chars[i];
    }
    if (line) text(line, x, y + index * lineHeight, size, color);
  }
  function rect(x, y, w, h, color, radius = 0) {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x, y, w, h, radius);
    c.fill();
  }
  function line(x1, y1, x2, y2, color = p.line) {
    c.strokeStyle = color; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
  }
  rect(0, 0, width, canvas.height, p.paper);
  text("WISE HOLD", 48, 61, 37, p.ink, 800);
  rect(48, 72, 64, 5, p.gold);
  text("季度持仓研究", 1032, 59, 24, p.ink, 600, "right");
  line(48, 94, 1032, 94, p.ink);

  // Identity is the focal point; crop the genuine profile photo without stretching it.
  fit(fund.profile.person || fund.profile.name, 48, 220, 680, 96, p.ink, 800, "left", 40);
  const quarter = H.quarter(fund.currentReportDate);
  const [year, season] = quarter.split(" ");
  text(year, 48, 303, 54, p.ink, 750);
  rect(206, 252, 105, 63, p.gold);
  text(season || "—", 218, 303, 54, p.ink, 750);
  text("持仓变化", 330, 303, 51, p.ink, 750);
  fit(fund.profile.entity, 48, 346, 680, 25, p.muted, 400);
  wrap(fund.profile.intro, 48, 402, 984, 23, p.ink, 2, 34);
  c.save();
  c.beginPath(); c.arc(897, 242, 133, 0, Math.PI * 2); c.clip();
  rect(764, 109, 266, 266, p.surface);
  if (portrait) {
    const side = Math.min(portrait.naturalWidth, portrait.naturalHeight) / (fund.profile.avatarScale || 1);
    const [px, py] = fund.profile.avatarPosition || [0.5, 0.5];
    c.drawImage(portrait, (portrait.naturalWidth - side) * px, (portrait.naturalHeight - side) * py, side, side, 764, 109, 266, 266);
  } else text(fund.profile.initials || (fund.profile.person || fund.profile.name).slice(0, 2), 897, 262, 55, p.ink, 700, "center");
  c.restore();

  rect(0, 470, 1080, 179, p.ink);
  fit(H.money(stats.value), 48, 557, 600, 76, p.gold, 750);
  text(`${kindLabels[kind]}申报市值`, 48, 606, 24, "#f7f6f0", 500);
  fit(`上季 ${H.money(stats.priorValue)}`, 650, 606, 300, 24, "#f7f6f0", 400, "right");
  line(700, 501, 700, 618, "#66717b");
  fit(`${stats.count ?? "—"} 项`, 756, 557, 270, 68, p.gold, 750);
  text(`上季 ${stats.priorCount ?? "—"} 项`, 756, 606, 25, "#f7f6f0");

  text("本季重点", 48, 712, 35, p.ink, 750);
  line(230, 701, 1032, 701, p.ink);
  if (highlights.length) highlights.forEach((r, i) => {
    const x = 48 + i * 338;
    if (i) line(x - 18, 741, x - 18, 822);
    fit(r.displayName, x, 770, 138, 29, p.ink, 700);
    fit(changeLabel(r), x + 302, 770, 158, 32, changeColor(r.state), 750, "right");
    const unit = r.shareType === "PRN" ? "（本金）" : "股";
    fit(`${quantity(r.priorShares)} → ${quantity(r.shares)}${unit}`, x, 809, 307, 22, p.muted);
  });
  else text(!comparable ? "上季报告缺失，仅展示本季申报" : "本季暂无该类别的持仓记录", 48, 782, 26, p.muted);

  text(rows.length === 10 ? "前十持仓" : `本季持仓 · ${rows.length} 项`, 48, 887, 36, p.ink, 750);
  text(comparable ? `对比 ${H.quarter(fund.previousReportDate)}` : "上季报告缺失", 1032, 883, 23, p.muted, 400, "right");
  rect(36, 922, 1008, 44, p.surface, 6);
  text("#", 52, 951, 19, p.muted);
  text("公司 / 证券", 111, 951, 20, p.muted);
  text("申报市值", 567, 951, 20, p.muted, 400, "right");
  text("持仓权重", 605, 951, 20, p.muted);
  text(kind === "STOCK" ? "持股数变化" : quantityTitle, 1018, 951, 20, p.muted, 400, "right");
  rows.forEach((r, i) => {
    const y = tableTop + i * rowHeight;
    if (r.key === highlights[0]?.key && ["decrease", "exit"].includes(r.state)) rect(36, y, 1008, rowHeight, p.softRed);
    text(String(i + 1).padStart(2, "0"), 52, y + 43, 24, p.muted, 500);
    fit(r.displayName, 111, y + 29, 280, 28, p.ink, 700);
    const rowIdentifier = r.ticker || `CUSIP ${r.cusip || r.displaySymbol}`;
    fit(`${rowIdentifier}${kind === "ALL" ? ` · ${kindLabels[r.kind] || r.kind}` : ""}`, 111, y + 54, 275, 18, p.muted);
    fit(H.money(r.value), 567, y + 43, 169, 27, p.ink, 600, "right");
    rect(605, y + 27, 129, 15, p.track, 2);
    const weight = Number.isFinite(r.weight) ? r.weight : null;
    if (weight > 0) rect(605, y + 27, Math.max(1, 129 * Math.min(weight, 100) / 100), 15, p.blue, 2);
    fit(weight == null ? "—" : weight.toFixed(2) + "%", 831, y + 43, 89, 24, p.ink, 500, "right");
    fit(`上季 ${Number.isFinite(r.priorWeight) ? r.priorWeight.toFixed(2) + "%" : "—"}`, 605, y + 58, 215, 15, p.muted);
    const colored = ["increase", "decrease", "exit", "new"].includes(r.state);
    rect(857, y + 17, 173, 39, colored ? changeColor(r.state) : p.track, 9);
    fit(changeLabel(r), 943, y + 45, 157, 25, colored ? "#fff" : p.ink, 650, "center");
    line(48, y + rowHeight, 1032, y + rowHeight);
  });
  if (!rows.length) text("该类别本季无持仓记录。", 48, tableTop + 43, 25, p.muted);

  rect(36, activityTop, 1008, 77, p.surface, 8);
  const counts = stats.counts;
  fit(comparable
    ? `全组合  ·  ${activityGroups.map(g => `${g.label} ${counts[g.key]}`).join("  ·  ")}`
    : "两季资料尚不完整 · 数量变化待对比", 57, activityTop + 36, 964, 27, p.ink, 650);
  text("数量不变时，价格和组合总市值的波动也会改变仓位。", 57, activityTop + 62, 19, p.muted);

  text("前十之外的调仓", 48, activityTop + 130, 34, p.ink, 750);
  line(340, activityTop + 118, 1032, activityTop + 118, p.ink);
  text(comparable ? `另有 ${outsideCount} 项变化 · 前十内的动作已在上表展示，此处不重复` : "两季数据不完整，暂不能判断前十之外的调仓", 48, activityTop + 163, 21, p.muted);
  let activityY = activityTop + 183;
  shownGroups.forEach((group) => {
    rect(36, activityY, 1008, 44, p.surface, 6);
    text(`${group.label}  ${group.count} 项`, 52, activityY + 30, 24, group.color, 650);
    text("上季 → 本季数量", 804, activityY + 29, 19, p.muted, 400, "right");
    text(quantityTitle, 1025, activityY + 29, 19, p.muted, 400, "right");
    activityY += 58;
    group.rows.forEach((row) => {
      fit(row.displayName, 52, activityY + 25, 410, 24, p.ink, 650);
      const identifier = row.ticker || `CUSIP ${row.cusip || row.displaySymbol}`;
      const category = kind === "ALL" ? ` · ${kindLabels[row.kind] || row.kind}` : "";
      fit(`${identifier}${category}${row.securityClass ? ` · ${row.securityClass}` : ""}`, 52, activityY + 50, 410, 16, p.muted);
      const unit = row.shareType === "PRN" ? "（本金）" : "股";
      fit(`${quantity(row.priorShares)} → ${quantity(row.shares)}${unit}`, 804, activityY + 37, 325, 23, p.ink, 400, "right");
      fit(changeLabel(row), 1025, activityY + 37, 185, 25, group.color, 650, "right");
      line(48, activityY + 62, 1032, activityY + 62);
      activityY += 70;
    });
    if (group.count > group.rows.length) {
      text(`另 ${group.count - group.rows.length} 项 · 此处按两季较高申报市值列出前 ${group.rows.length} 项，完整名单见网站`, 52, activityY + 20, 18, p.muted);
      activityY += 34;
    }
    activityY += 16;
  });
  if (!shownGroups.length) text(comparable ? "本季调仓均已在前十持仓中展示。" : "数据未齐，暂不生成调仓名单。", 48, activityY + 26, 23, p.muted);
  else {
    const emptyLabels = activityGroups.filter((group) => group.count === 0).map((group) => group.label);
    if (emptyLabels.length) text(`前十之外  无${emptyLabels.join("、无")}。`, 48, activityY + 20, 20, p.muted);
  }

  fit(`SEC 13F · 持仓截至 ${fund.currentReportDate} · ${fund.current?.filingDate || "—"} 提交`, 48, footerTop + 7, 984, 21, p.muted);
  fit(confidential ? "含保密申报。新披露和未再披露仅说明披露状态变化，详见原始申报。" : "按本季申报市值排序。可在 WiseTicks 查看完整季度变化与原始申报。", 48, footerTop + 36, 984, 18, p.muted);
  fit("数量变化未调整公司行动。期权按标的价值申报。申报数据仅反映期末持仓。", 48, footerTop + 64, 984, 18, p.muted);
  wrap(`原始申报  ${sources}`, 48, footerTop + 92, 984, 17, p.muted, sourceLines, 24);
  if (fund.profile.avatarSource?.license) {
    const credit = fund.profile.avatarSource;
    fit(`人物图片  ${credit.credit} · ${credit.license} · 已缩放，来源见网站`, 48, footerTop + 117 + (sourceLines - 1) * 24, 984, 16, p.muted);
  }
  const signatureY = canvas.height - 85;
  line(48, signatureY - 51, 1032, signatureY - 51, p.ink);
  text("WiseTicks", 48, signatureY + 1, 30, p.ink, 800);
  text("季度持仓研究", 48, signatureY + 34, 20, p.muted);
  const signatureRight = authorPortrait ? 916 : 1032;
  fit(`作者  ${author}`, signatureRight, signatureY, signatureRight - 335, 23, p.ink, 650, "right");
  fit(url.replace(/^https?:\/\//, ""), signatureRight, signatureY + 34, signatureRight - 245, 23, p.ink, 600, "right");
  rect(signatureRight - 215, signatureY + 46, 215, 4, p.gold);
  if (authorPortrait) {
    c.save();
    c.beginPath(); c.arc(984, signatureY + 4, 46, 0, Math.PI * 2); c.clip();
    c.drawImage(authorPortrait, 938, signatureY - 42, 92, 92);
    c.restore();
    c.strokeStyle = p.gold; c.lineWidth = 2;
    c.beginPath(); c.arc(984, signatureY + 4, 48, 0, Math.PI * 2); c.stroke();
  }
  return canvas;
}

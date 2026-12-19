export const PENDING_DAILY = "待确认";

export function isUsableSnapshotStatus(status) {
  return status === "fresh" || status === "stale";
}

export function formatAsOf(value) {
  if (!value) return null;
  const text = String(value).trim();
  const date = text.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2}))?$/.test(text)
    || !Number.isFinite(Date.parse(text))) return null;
  return new Date(date).toISOString().slice(0, 10) === date ? date : null;
}

export function formatLastmod(value) {
  if (!formatAsOf(value)) return null;
  const text = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const parsed = Date.parse(text);
  if (!Number.isFinite(parsed)) return formatAsOf(text);
  return text.replace(/\.\d+/, "");
}

export function emptyDailySnapshot(reason = "unavailable") {
  return {
    ok: false,
    reason,
    generatedAt: null,
    expected: null,
    funds: { data: [], count: 0, status: "unavailable", as_of: null, source: {} },
    etfs: { data: [], count: 0, status: "unavailable", as_of: null, source: null },
  };
}

export function snapshotByCode(snapshot) {
  const map = new Map();
  for (const row of snapshot?.funds?.data || []) {
    if (row?.code) map.set(String(row.code), { kind: "fund", row });
  }
  for (const row of snapshot?.etfs?.data || []) {
    if (row?.code) map.set(String(row.code), { kind: "etf", row });
  }
  return map;
}

function subscriptionLabel(row) {
  const raw = String(row?.subscription_status || row?.buy_status || "").toLowerCase();
  if (raw === "suspended" || raw === "closed") return "暂停申购";
  if (raw === "limited") return "限额申购";
  if (raw === "open") return "开放申购";
  return null;
}

export function formatFundDaily(row) {
  const asOf = formatAsOf(row?.subscription_as_of);
  const usable = isUsableSnapshotStatus(row?.subscription_snapshot_status) && Boolean(asOf);
  if (!usable) return { text: PENDING_DAILY, asOf: null, usable: false };
  const status = subscriptionLabel(row);
  const limit = String(row?.daily_limit || "").trim();
  if (status === "暂停申购" || /暂停申购/.test(limit)) {
    return { text: "暂停申购", asOf, usable: true };
  }
  if (limit && status && !limit.includes(status)) {
    return { text: `${status} · ${limit}`, asOf, usable: true };
  }
  if (limit) return { text: limit, asOf, usable: true };
  if (status) return { text: status, asOf, usable: true };
  return { text: PENDING_DAILY, asOf, usable: false };
}

export function formatEtfDaily(row) {
  const asOf = formatAsOf(row?.premium_as_of || row?.premium_quote_as_of || row?.quote_as_of);
  const usable = isUsableSnapshotStatus(row?.premium_snapshot_status) && Boolean(asOf);
  const premium = row?.premium ?? row?.premium_pct;
  if (!usable || premium === null || typeof premium !== "number" || !Number.isFinite(premium)) {
    return { text: PENDING_DAILY, asOf: usable ? asOf : null, usable: false };
  }
  return { text: `${Number(premium).toFixed(2)}%`, asOf, usable: true };
}

export function datedDailyText(daily) {
  if (!daily?.usable) return PENDING_DAILY;
  return daily.asOf ? `${daily.text}（${daily.asOf}）` : daily.text;
}

// Normalize the public board before generating independent HTML. Keep each
// observation date, distinguish publication lag from an unverified quote,
// and never substitute direct-sale limits for the agency channel.
export function publicObservation(kind, row, board, today) {
  const pending = { text: PENDING_DAILY, usable: false, asOf: null, historical: false };
  const etf = kind === 'etf';
  const section = etf ? board.etfs : board.funds;
  if (!row || section?.status === 'unavailable') return pending;
  const expected = formatAsOf(etf ? board.expected?.etf_close_date : board.expected?.fund_subscription_date);
  let daily, navDate, stale = section?.status === 'stale';
  if (etf) {
    const quote = formatAsOf(row.premium_quote_as_of ?? row.quote_as_of);
    navDate = formatAsOf(row.premium_nav_as_of ?? row.nav_as_of ?? row.nav_date);
    if (!quote || !navDate || quote > today || navDate > today ||
        !Number.isFinite(row.nav) || row.nav <= 0 || !Number.isFinite(row.market_price) || row.market_price <= 0 ||
        !Number.isFinite(row.premium) || Math.abs(100 * (row.market_price / row.nav - 1) - row.premium) > .011 ||
        row.premium_alignment === 'misaligned' || row.premium_status === 'misaligned') return pending;
    daily = formatEtfDaily({ ...row, premium_as_of: quote });
    stale ||= row.premium_snapshot_status === 'stale' || row.premium_status === 'stale' ||
      (quote !== navDate && row.premium_alignment !== 'expected_lag');
  } else {
    const channel = row.subscription_channels?.agency;
    if ((row.subscription_caliber && row.subscription_caliber !== 'eastmoney_agency') ||
        (row.subscription_channels && (channel?.channel !== 'agency' || !isUsableSnapshotStatus(channel.snapshot_status))) ||
        !isUsableSnapshotStatus(row.subscription_snapshot_status)) return pending;
    const status = channel ? channel.status : row.subscription_status;
    if (!['limited','suspended','open'].includes(status)) return pending;
    const limit = channel ? channel.daily_limit_cny : row.daily_limit_cny;
    daily = formatFundDaily({ subscription_status: status,
      subscription_as_of: channel ? channel.as_of : row.subscription_as_of,
      subscription_snapshot_status: row.subscription_snapshot_status,
      daily_limit: status === 'limited' && Number.isFinite(limit) && limit > 0 ? limit + '元' : '' });
    stale ||= row.subscription_snapshot_status === 'stale' || channel?.snapshot_status === 'stale';
  }
  if (!daily.usable || daily.asOf > today) return pending;
  const historical = stale || daily.asOf !== expected || formatAsOf(board.generatedAt) !== today;
  const dates = etf ? ' · 净值 ' + navDate : '';
  return { ...daily, historical, text: datedDailyText(daily) + dates + (historical ? ' · 历史快照' : '') };
}

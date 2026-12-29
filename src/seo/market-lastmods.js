import { formatLastmod } from "./daily-snapshot.js";
import { EARNINGS_SEO, MACRO_SEO } from "./seo-content.js";
import { defaultMacroWeek, filterMacroReleases, WEEK_OFFSETS } from "../../stocks-preview/macro-model.js";
import { calendarWithOfficialDates, pceHistory } from "../../stocks-preview/macro-pce.js";
import { earningsWeekSummary } from "../../stocks-preview/earnings-calendar-model.js";
import { OFFICIAL_EVENTS } from "../../stocks-preview/earnings-official-events.js";

function pastLastmod(value, now) {
  const date = formatLastmod(value);
  if (!date) return null;
  if (date.length === 10) {
    const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai" }).format(now);
    return date <= today ? date : null;
  }
  return Date.parse(date) <= Number(now) ? date : null;
}

function latestLastmod(...dates) {
  return dates.filter(Boolean).sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? null;
}

export function macroPrerenderRows(snapshot, now) {
  const zone = "Asia/Shanghai";
  const offset = WEEK_OFFSETS[defaultMacroWeek(now, zone)];
  const releases = calendarWithOfficialDates(snapshot?.data, now).filter((item) =>
    typeof item?.title === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item.date) &&
    (!item.at || Number.isFinite(Date.parse(item.at))));
  const weekly = filterMacroReleases(releases, { now, offset, zone });
  const important = weekly.filter(item => item.priority <= 2);
  return (important.length ? important : weekly).slice(0, 12);
}

// Only sources with a material revision timestamp may set lastmod. The public
// fund and ETF board currently carries observation dates and check metadata,
// which are not content revisions. Missing or stale data never uses build time.
export function marketContentLastmods({ hubAssets, now = new Date() }) {
  const dates = {};
  const macro = hubAssets?.macroCalendar;
  // The refresh job updates this field when its semantic content hash changes.
  if (macro?.schema_version === 2 && (macroPrerenderRows(macro, now).some(item => item.priority <= 2 && !item.archive) ||
      (macro.data?.metrics?.pce?.readings?.length && pceHistory(macro.data, now).rows.length))) {
    const lastmod = pastLastmod(macro.updated_at, now);
    if (lastmod) dates[MACRO_SEO.path] = lastmod;
  }

  const { days } = earningsWeekSummary(hubAssets?.calendar, OFFICIAL_EVENTS, hubAssets?.tracked, now);
  const earningsDate = latestLastmod(...days.map(({ coverage }) => {
    const observed = pastLastmod(coverage?.lastSuccessAt, now);
    const revised = pastLastmod(coverage?.materialUpdatedAt, now);
    return observed && revised && Date.parse(revised) <= Date.parse(observed) ? revised : null;
  }));
  if (earningsDate) {
    dates[EARNINGS_SEO.path] = earningsDate;
    dates["/stocks"] = earningsDate;
  }
  return dates;
}

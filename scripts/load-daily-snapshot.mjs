import { emptyDailySnapshot } from "../src/seo/daily-snapshot.js";
import { SITE_ORIGIN } from "../src/seo/seo-content.js";

function snapshotOrigin() {
  return (process.env.WISEETF_SNAPSHOT_ORIGIN || SITE_ORIGIN).replace(/\/$/, "");
}

export async function loadDailySnapshot({ timeoutMs = 8000 } = {}) {
  const url = `${snapshotOrigin()}/api/daily-board`;
  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return emptyDailySnapshot(`http_${response.status}`);
    const payload = await response.json();
    const funds = Array.isArray(payload?.funds?.data) ? payload.funds : null;
    const etfs = Array.isArray(payload?.etfs?.data) ? payload.etfs : null;
    if (!funds && !etfs) return emptyDailySnapshot("invalid_payload");
    const empty = emptyDailySnapshot();
    const missing = !funds || !etfs;
    return {
      ok: !missing,
      reason: missing ? "partial_payload" : null,
      generatedAt: payload.generated_at || null,
      expected: payload.expected || null,
      funds: funds || empty.funds,
      etfs: etfs || empty.etfs,
    };
  } catch {
    return emptyDailySnapshot("unavailable");
  }
}

export async function loadEarningsCalendarSnapshot({ timeoutMs = 2500, fetchSnapshot = fetch } = {}) {
  try {
    const response = await fetchSnapshot(`${snapshotOrigin()}/api/market/earnings-calendar`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return null;
    const { data } = await response.json();
    const coverage = data?.coverage;
    if (!Array.isArray(coverage) || coverage.length > 70) return null;
    return { schemaVersion: 1, coverage };
  } catch {
    return null;
  }
}

export async function loadMacroCalendarSnapshot({ timeoutMs = 2500 } = {}) {
  try {
    const response = await fetch(`${snapshotOrigin()}/api/market/macro`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return null;
    const snapshot = await response.json();
    return snapshot?.schema_version === 2 && Array.isArray(snapshot.data?.releases) ? snapshot : null;
  } catch {
    return null;
  }
}

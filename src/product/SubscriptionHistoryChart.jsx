import HistoryTable from './HistoryTable.jsx';
import QuotaNoticeLink from '../tools/QuotaNoticeLink.jsx';
import { Line, LineChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { noticeSummary, reviewQuotaChange } from '../tools/quota-trend.js';
import { announcementFor, chinaDay } from '../tools/quota-history.js';
import { agencyWindow, emptyHistoryCopy, limitSeries } from "../data/subscription-history.js";

const COLORS = {
  agency: "#2878ff",
};
const initialChartSize = { width: 0, height: 220 };

function formatAmount(value) {
  if (value == null || !Number.isFinite(Number(value))) return "—";
  const amount = Number(value);
  return Number.isInteger(amount) ? `${amount}元` : `${amount.toFixed(2)}元`;
}

function ChartTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  if (!point?.date) return null;
  const statusLabel = point.status === "suspended" ? "暂停申购" : point.status === "open" ? "开放申购" : "限额申购";
  return (
    <div className="subhist-tooltip">
      <strong>{point.date}</strong>
      <span>{statusLabel}{point.daily_limit ? ` · ${point.daily_limit}` : point.daily_limit_cny != null ? ` · ${formatAmount(point.daily_limit_cny)}` : ""}</span>
    </div>
  );
}

export default function SubscriptionHistoryChart({
  code,
  caption,
  points = [],
  events = [],
  channel = "agency",
  emptyText = emptyHistoryCopy(),
}) {
  const today=chinaDay();
  const chartData=limitSeries(points,today);
  const hasNumeric = chartData.some((item) => item.chart_value != null);
  const changeEvents = (events || []).filter((item) => item.channel === channel && item.date<=today && (!item.code || item.code===code)).reverse();

  return (
    <section className="subhist-block">
      <p className="pd-history-copy">{caption}</p>
      {chartData.length > 0 && <p className="pd-history-copy">{agencyWindow(points, today)}</p>}
      {chartData.length === 0 ? (
        <p className="pd-history-copy">{emptyText}</p>
      ) : (
        <>
          {hasNumeric ? (
            <div className="subhist-chart">
              <ResponsiveContainer width="100%" height={220} initialDimension={initialChartSize}>
                <LineChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="var(--wt-ui-border)" strokeDasharray="4 5" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: "#7c8598", fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis width={52} tickFormatter={(value) => (value >= 10000 ? `${value / 10000}万` : `${value}`)} tick={{ fill: "#7c8598", fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip filterNull={false} content={<ChartTooltip />} />
                  <Line dataKey="chart_value" type="stepAfter" name="代销限额" stroke={COLORS.agency} dot={{r:2}} strokeWidth={2} isAnimationActive={false} connectNulls={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="pd-history-copy">已记录的观察日里没有可绘制的限额数字，暂停或开放会列在下方变化里。</p>
          )}
          <HistoryTable rows={chartData} type="fund"/>
          {changeEvents.length > 0 && (
            <ul className="subhist-events">
              {changeEvents.map(event=>{
                const {notice}=reviewQuotaChange({...event,code},points,today,events);
                const link=notice||announcementFor(code);
                return <li key={event.date+event.kind}>
                  <strong>{event.label}</strong>
                  {event.kind!=='recorded' && <div>{noticeSummary(notice,points,event.date)}{' '}
                    {link && <QuotaNoticeLink href={link.href}>{link.label} ↗</QuotaNoticeLink>}
                  {notice?.limitUrl && <> <QuotaNoticeLink href={notice.limitUrl}>同日限额公告 ↗</QuotaNoticeLink></>}</div>}
                </li>;
              })}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

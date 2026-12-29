import { quotaHistory } from '../tools/quota-history.js';
import { quotaTrend, reviewQuotaChange, noticeSummary } from '../tools/quota-trend.js';
import { productRoute } from '../product/product-detail-model.js';
import { formatAsOf } from './daily-snapshot.js';

export function quotaSummary(archive, products, today, escape) {
  const end = formatAsOf(archive?.as_of);
  if (!end || end>today) return '';
  const identities = new Map(products.map(p=>[p.code,p]));
  const points = quotaTrend(archive,identities,{today,period:7});
  const changes = quotaHistory(archive,identities,'all','').filter(c=>c.date<=end).slice(0,3);
  const latest = points.at(-1);
  const counts = latest?.compared
    ? end+' · '+latest.compared+' 只可与上一工作日同源存档比较，'+latest.count+' 只发生变化。'
    : end+' · 暂无相邻工作日的同源可比记录。';
  const entries = changes.map(({row,date,from,to,event})=>{
    const {notice}=reviewQuotaChange(event,archive.data?.[row.code]?.data,end,archive.events);
    const link = escape(noticeSummary(notice,archive.data?.[row.code]?.data,date)) + (notice
      ? ` <a href="${escape(notice.href)}" rel="noopener noreferrer">${escape(notice.label)}</a>` : '')
      +(notice?.limitUrl?` <a href="${escape(notice.limitUrl)}" rel="noopener noreferrer">同日限额公告</a>`:'');
    return `<li>${escape(date)} · <a href="${productRoute(row)}">${escape(row.code)} ${escape(row.name)}</a> · ${escape(from)} → ${escape(to)}。 ${link}</li>`;
  }).join('');
  return `<section><h2>近期代销额度变化</h2><p>${counts}日期为代销记录日，节假日的记录不表示基金可交易。</p>
    ${entries ? '<ul>'+entries+'</ul>' : ''}
    <a href="/today/qdii-limits?history=changes">查看额度变化趋势、恢复与暂停记录</a></section>`;
}

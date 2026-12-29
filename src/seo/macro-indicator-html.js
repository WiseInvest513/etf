import { MACRO_PAGES } from '../../stocks-preview/macro-pages.js';
import { buildIndicator, indicatorPeriod, indicatorValue } from '../../stocks-preview/macro-indicators.js';
import { macroTimestamp } from '../../stocks-preview/macro-model.js';
import { humanPoint } from '../../stocks-preview/macro-insights.js';

export function indicatorLinks() {
  return '<div class="links">'+MACRO_PAGES.map(p=>'<a href="'+p.path+'">'+p.label+'</a>').join('')+'</div>';
}

export function indicatorHtml(page, data, escape, now) {
  const model = buildIndicator(page,data,now);
  const {rows, next, nextLabel, modes, forecast, checkedAt, reason, archive} = model;
  const policy=page.metric==='fomc';
  const format = x=>escape(indicatorValue(page,x));
  const date = d=>escape(indicatorPeriod(page,d));
  const latest=rows.at(-1);
  const tables=modes.map(({name,fields})=>{
    const summary=fields.map(([key,label])=>label+' '+format(latest[key])).join('，');
    const columns=fields.map(([,label])=>'<th scope="col">'+label+'</th>').join('');
    const values=[...rows].reverse().map(row=>'<tr><th scope="row">'+date(row.period)+'</th>'+
      fields.map(([key])=>'<td>'+format(row[key])+'</td>').join('')+
      (policy?'<td>'+escape(row.bps)+'bp</td>':'')+'</tr>').join('');
    return '<section><h2>'+date(latest.period)+' · '+name+'</h2><p>'+summary+'</p>'+
      '<details><summary>查看'+name+'历史记录</summary><div style="overflow-x:auto"><table><thead><tr><th scope="col">'+
      (policy?'生效日':'数据期')+'</th>'+columns+(policy?'<th scope="col">调整</th>':'')+
      '</tr></thead><tbody>'+values+'</tbody></table></div></details></section>';
  }).join('');
  const stamp=checkedAt?(archive?'存档核对 ':'数据记录 ')+escape(policy?checkedAt:macroTimestamp(checkedAt))+'。':'';
  const matched=model.matchedAt?'与 '+escape(macroTimestamp(model.matchedAt))+' 采集数据的重叠期一致。':'';
  const upcoming=next?'<a href="'+escape(next.url)+'">'+escape(nextLabel)+'</a>':escape(nextLabel);
  const sources=model.ids.map(id=>'<a href="https://fred.stlouisfed.org/series/'+id+'">FRED '+id+'</a>').join('');
  const saved=forecast?.history.at(-1);
  const expectations=saved?escape(forecast.edition||page.label)+' · '+
    '<a href="https://www.nasdaq.com/market-activity/economic-calendar">Nasdaq</a> 公布前预期 '+
    escape(humanPoint(saved.consensus,page.metric))+'，留档于 '+escape(macroTimestamp(saved.recorded_at))+'，公布时间 '+
    escape(macroTimestamp(saved.at))+'。'+(forecast.actual?'日历公布值 '+escape(humanPoint(forecast.actual,page.metric))+'。':'同次日历结果未收录。'):reason;
  return '<article data-macro-indicator="'+page.slug+'"><h1>'+page.heading+'</h1><p>'+page.description+'</p>'+
    '<p>'+upcoming+'</p>'+(tables||'<p>暂未取得可核验的历史序列。</p>')+
    '<p>'+model.note+' 缺失值记为 —。'+stamp+matched+(policy?'':'历史含修订，与首次公布值可能有差异。')+'</p>'+
    '<h2>公布前预期</h2><p>'+expectations+'</p><div class="links"><a href="'+page.source+'">'+page.agency+
    ' 原始资料</a>'+sources+'<a href="/stocks/macro">美国经济数据日历</a></div>'+indicatorLinks()+'</article>';
}

import { historyTable } from '../product/history-table.js';
import { closeArchive, closeMethod, describeWindow } from '../product/close-archive.js';
import { agencyWindow, limitSeries } from '../data/subscription-history.js';
import { noticeSummary, reviewQuotaChange } from '../tools/quota-trend.js';
import { announcementFor, quotaHistory } from '../tools/quota-history.js';

// All labels are fixed; data cells are normalized dates, finite numbers or known statuses.
function table(rows,type) {
  const {headers,cells,title}=historyTable(rows,type);
  if(!cells.length) return '';
  return '<details><summary>'+title+'</summary><div style="overflow:auto;max-height:330px" tabindex="0">'
    +'<table style="width:100%;white-space:nowrap"><caption>'+title+'</caption><thead><tr>'
    +headers.map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr></thead><tbody>'
    +cells.map(([date,...values])=>'<tr><th scope="row">'+date+'</th>'+values.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')
    +'</tbody></table></div></details>';
}

// Static and accessible even without the chart bundle. Nulls break each path.
function trend(rows,key,title,step=false) {
  const values=rows.map(p=>p[key]).filter(Number.isFinite);
  if(!values.length) return '';
  const min=Math.min(...values), max=Math.max(...values);
  const x=i=>rows.length===1?240:Math.round(10+460*i/(rows.length-1));
  const y=v=>max===min?54:Math.round(94-80*(v-min)/(max-min));
  let path='',dots='',open=false;
  rows.forEach((p,i)=>{
    const value=p[key];
    if(!Number.isFinite(value)) {open=false;return;}
    const a=x(i), b=y(value);
    path+=open?(step?'H'+a+'V'+b:'L'+a+' '+b):'M'+a+' '+b;
    if(step || !open || !Number.isFinite(rows[i+1]?.[key])) dots+='<circle cx="'+a+'" cy="'+b+'" r="2"/>';
    open=true;
  });
  return '<figure style="margin:8px 0"><figcaption>'+title+' · '+rows[0].date+' 至 '+rows.at(-1).date+' · '+min+' 至 '+max+'</figcaption>'
    +'<svg viewBox="0 0 480 108" role="img" aria-label="'+title+'" width="100%" style="max-width:680px" fill="#4164ed"><path d="'+path+'" fill="none" stroke="#4164ed" stroke-width="2"/>'+dots+'</svg></figure>';
}

export function etfHistoryHtml(code,today,updates) {
  const model=closeArchive(code,today,updates?.[code]);
  if(!model) return '<p>暂无可核对的同日收盘价和净值记录。</p>';
  const {rows,stats,provider}=model;
  const dated=rows.slice(-5).reverse().map(p=>'<li>'+p.date+' · 收盘 '+p.market_price+' 元 · 净值 '+p.nav+' 元 · 折溢价率 '+p.premium.toFixed(2)+'%</li>').join('');
  return '<section><h2>历史收盘折溢价率</h2><p>'+closeMethod(provider,rows.length)+'</p>'
    +'<p><strong>收盘分位 · '+model.latest.date+'</strong>（同日收盘 '+model.latest.premium.toFixed(2)+'%）</p>'
    +stats.map(s=>'<p>'+describeWindow(s)+'</p>').join('')
    +trend(rows,'premium','收盘折溢价率（%）')+'<ul>'+dated+'</ul>'+table(rows,'etf')+'</section>';
}

export function quotaHistoryHtml(product,archive,today,escape) {
  const code=product.code;
  const saved=archive?.data?.[code];
  if(!saved || (saved.code && saved.code!==code) || !Array.isArray(saved.data)) return '';
  const rows=limitSeries(saved.data,today);
  if(!rows.length) return '';
  const events=(Array.isArray(saved.events)?saved.events:[]).filter(e=>e && (!e.code || e.code===code)).map(e=>({...e,code}));
  const changes=quotaHistory({events},new Map([[code,product]]),'all','').filter(c=>c.date<=rows.at(-1).date);
  const items=changes.map(({date,event,from,to})=>{
    const {notice}=reviewQuotaChange(event,saved.data,today,events);
    const link=notice||announcementFor(code);
    return '<li>'+escape(from)+' → '+escape(to)+' · '+escape(noticeSummary(notice,saved.data,date))
      +(link?' <a href="'+escape(link.href)+'" rel="noopener noreferrer">'+escape(link.label)+'</a>':'')
      +(notice?.limitUrl?' <a href="'+escape(notice.limitUrl)+'" rel="noopener noreferrer">同日限额公告</a>':'')+'</li>';
  }).join('');
  const chart=trend(rows,'chart_value','代销单日限额（元）',true);
  const days=rows.filter(p=>p.date).slice(-5).reverse().map(p=>'<li>'+p.date+' · '+(p.chart_value!=null?p.chart_value+' 元':
    p.status==='suspended'?'暂停申购':p.status==='open'?'开放申购':'额度待核实')+'</li>').join('');
  return '<section><h2>代销申购额度历史</h2><p>东方财富基金接口 · 仅反映代销平台。暂停、开放及缺档不折算为 0 元，节假日记录不表示可交易。</p>'
    +'<p>'+escape(agencyWindow(saved.data,today))+'</p>'
    +(chart||'<p>暂无可绘制的数字限额。</p>')+'<ul>'+days+'</ul>'+table(rows,'fund')+(items?'<h3>额度变化与公告</h3><ul>'+items+'</ul>':'')+'</section>';
}

import {QUOTES,money,pct,dateTime,dateKey} from './stock-model.js';
import {CompanyButton} from './StockPrimitives.jsx';
import {useStockQuotes} from '../src/data/useStockQuotes.js';
import {stockQuoteLabel} from '../src/data/stock-quotes.js';

export function Change({value,className=''}){return <span className={`sp-change ${value>0?'is-up':value<0?'is-down':'is-flat'} ${className}`}>{pct(value)}</span>;}
export function QuoteStamp({quote}){
 return <small className={`sp-quote-stamp ${quote?.status==='cached'?'':'is-dated'}`} title={quote?.asOf?`${dateTime(quote.asOf)} 北京时间 · 常规时段 · ${quote.currency} · ${quote.source}`:'尚无带时点的有效报价'}>{stockQuoteLabel(quote)}{quote?.asOf?` · ${dateKey(quote.asOf)} 美东`:''}</small>;
}
export function QuoteCoverage(){
 const {quotes,loading,error,sharedCount,archiveCount}=useStockQuotes();
 const dates=Object.values(quotes).map(q=>dateKey(q.asOf)).filter(Boolean).sort();
 return <span className="sp-quote-coverage" role="status">{loading?'正在读取共享行情':error?'共享行情暂不可用':`共享快照 ${sharedCount} 家`}{archiveCount?` · 历史归档 ${archiveCount} 家`:''}<small>常规时段{dates.length?` · ${dates[0]}${dates[0]!==dates.at(-1)?` 至 ${dates.at(-1)}`:''} 美东`:' · 报价暂缺'}</small></span>;
}
export function Quote({symbol,compact=false}){
 const {quotes}=useStockQuotes(),q=quotes[symbol];
 return <span className={`sp-quote ${compact?'is-compact':''}`} title={q?.asOf?`${stockQuoteLabel(q)} · ${dateTime(q.asOf)} 北京时间 · 常规时段 · ${q.currency} · ${q.source}`:'报价暂缺'}><b>{money(q?.price,q?.currency)}</b><Change value={q?.changePct}/>{compact&&q?.status!=='cached'&&<small className="sp-quote-kind">{stockQuoteLabel(q)} · {dateKey(q?.asOf)?.slice(5)||'—'}</small>}</span>;
}
export function QuoteRow({symbol,openCompany}){return <div className="sp-quote-row"><CompanyButton symbol={symbol} onClick={openCompany}/><Quote symbol={symbol} compact/></div>;}
export function Sparkline({symbol}){
 // This dated daily-close archive is independent of the shared latest quote.
 const history=QUOTES[symbol]?.history||[],values=history.map(x=>x.close);
 if(values.length<2)return null;
 const min=Math.min(...values),max=Math.max(...values),span=max-min||1;
 return <figure className="sp-price-history"><svg className="sp-sparkline" viewBox="0 0 160 44" role="img" aria-label={`${symbol} ${dateKey(history[0].at*1000)} 至 ${dateKey(history.at(-1).at*1000)} 收盘走势`}><polyline fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" points={values.map((v,i)=>`${3+i*154/(values.length-1)},${39-(v-min)/span*34}`).join(' ')}/></svg><figcaption>收盘归档 · {dateKey(history.at(-1).at*1000)}</figcaption></figure>;
}

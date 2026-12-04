import {Arrow,BrandIcon} from '../platform/PlatformUI.jsx';
import {formatPercent} from '../data/model.js';
import {usePublicSnapshot} from '../data/usePublicSnapshot.js';
import {encyclopediaHref} from './index-content.js';

function Quote({title,symbol,data,percentage=false}){
  return <div className={`etf-hero-quote ${percentage?'is-tile':''}`}><small><BrandIcon symbol={symbol}/>{title}</small><strong>{percentage?formatPercent(data?.change_pct):Number.isFinite(data?.price)?`${symbol==='QQQ'?'$':''}${data.price.toLocaleString('en-US',{maximumFractionDigits:2})}`:'—'}</strong>{!percentage&&<span className={data?.change_pct>=0?'etf-positive':'etf-negative'}>{formatPercent(data?.change_pct)}</span>}<em>{data?.as_of?.slice(0,10)||'等待有效数据'}</em></div>;
}
export default function EtfPageHero({title,description,indexKey,market,children,compact=false,estimates=false}){
  const qqq=usePublicSnapshot('/api/market/charts/QQQ',{enabled:Boolean(indexKey==='NDX'&&!compact),interval:120000});
  const fx=usePublicSnapshot('/api/fx/usdcny',{enabled:!compact,interval:120000});
  return <section className={`etf-page-hero ${compact?'is-compact':''} ${estimates?'is-estimates':''}`}><div className="etf-hero-copy"><h1>{title}</h1><p>{description}</p>{indexKey&&<a href={encyclopediaHref(indexKey)}>📚 认识{indexKey==='NDX'?'纳斯达克100':indexKey==='SPX'?'标普500':'道琼斯工业指数'}<Arrow/></a>}</div>{children||(!compact&&<div className="etf-hero-quotes"><Quote percentage={estimates} title="纳斯达克100" symbol="NDX" data={market?.ndx_price}/>{indexKey==='NDX'?<Quote title="QQQ · 纳指100 ETF" symbol="QQQ" data={qqq.data}/>:<Quote percentage={estimates} title="标普500" symbol="SPX" data={market?.spx_price}/>}<div className={`etf-hero-quote ${estimates?'is-tile':''}`}><small>💱 美元 / 人民币</small><strong>{Number.isFinite(fx.data?.value)?fx.data.value.toFixed(4):market?.fx?.rate??'—'}</strong><em>{fx.data?.as_of||'汇率日期待确认'}{fx.meta?.status==='stale'?' · 历史参考':''}</em></div></div>)}</section>;
}

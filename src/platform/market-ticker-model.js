import { premiumOrder } from '../product/etf-activity.js';
import { etfPremiumView, formatPercent } from '../data/model.js';
import { fundOverview } from './overview-model.js';
import { beijingTime, priceText } from '../crypto/crypto-model.js';
import { getCryptoAssetPage } from '../crypto/crypto-seo.js';
import { getStockCompanyPage } from '../../stocks-preview/company-seo.js';

const QUOTES = [
  ['NDX','纳斯达克100','stocks','/etf/encyclopedia?index=NDX'],
  ['SPX','标普500','stocks','/etf/encyclopedia?index=SPX'],
  ['QQQ','QQQ','stocks','/etf/encyclopedia?index=NDX'],
  ['DJI','道琼斯','stocks','/etf/encyclopedia?index=DJI'],
  ['NVDA','英伟达','stocks',getStockCompanyPage('NVDA')?.path || '/stocks?view=companies'],
  ['AAPL','苹果','stocks',getStockCompanyPage('AAPL')?.path || '/stocks?view=companies'],
  ['MSFT','微软','stocks',getStockCompanyPage('MSFT')?.path || '/stocks?view=companies'],
  ['GOLD','黄金期货','metals','https://finance.yahoo.com/quote/GC=F/'],
  ['SILVER','白银期货','metals','https://finance.yahoo.com/quote/SI=F/'],
];
const CATEGORY={nasdaq_passive:'nasdaq',sp500_passive:'sp500',us_active:'active'};
const validNumber=value=>typeof value==='number'&&Number.isFinite(value);
const dated=(value,asOf)=>validNumber(value)&&Number.isFinite(Date.parse(asOf));
const old=(date,days=7,now=Date.now())=>!date||now-Date.parse(date)>days*86400000;
const time=value=>value?beijingTime(value):'时间待确认';
const day=value=>value?time(value).replace(/^\d{4}[-/]/,'').slice(0,5).replace('-','/'):'待确认';
const rating=value=>value<=25?'极度恐惧':value<45?'恐惧':value<=55?'中性':value<75?'贪婪':'极度贪婪';
export function tickerScope(path,section) {
  if(path==='/')return 'home';
  if(section==='ETF'&&['/indices','/nasdaq','/sp500','/active','/etf','/qdii','/etf/encyclopedia','/guide','/onchain'].includes(path))return 'etf';
  if(section==='美股')return 'stocks';
  if(section==='Web3')return 'crypto';
  return null;
}
function interleave(...groups) {
  const result=[];
  for(let index=0;groups.some(group=>index<group.length);index++)for(const group of groups)if(group[index])result.push(group[index]);
  return result;
}
export function buildTickerItems({scope,path='/',quotes={},board,market,sentiment,failed={},now=Date.now()}) {
  const stockRows=QUOTES.filter(([, ,group])=>scope==='home'||group==='stocks').map(([id,name,group,href])=>{
    const quote=quotes[id],asOf=quote?.as_of,available=dated(quote?.price,asOf)&&quote.price>0;
    const stale=available&&(quote.status==='stale'||failed.quotes||old(asOf,7,now));
    const unit=group==='metals'?'美元/盎司':['NDX','SPX','DJI'].includes(id)?'指数 · 较前收':'美元 · 较前收';
    return {id,name,group,href,symbol:id,value:available?priceText(quote.price,{currency:!['NDX','SPX','DJI'].includes(id)}):'—',change:available?quote.change_pct:null,
      note:available?`${unit} · ${time(asOf)}${stale?' · 历史快照':''}`:'报价暂缺',detail:`${quote?.source||'Yahoo Finance'} · ${unit} · ${time(asOf)}${stale?' · 历史快照':''}`};
  });
  const data=market?.data;
  const cryptoRows=['BTC','ETH','SOL','BNB'].map(symbol=>{
    const row=(data?.universe||data?.assets||[]).find(item=>item.symbol===symbol);
    const available=dated(row?.price_usd,row?.as_of)&&row.price_usd>0;
    const stale=available&&(market.status!=='fresh'||failed.crypto||old(row.as_of,1,now));
    return {id:symbol,symbol,name:symbol,group:'crypto',href:getCryptoAssetPage(symbol)?.path || '/crypto?view=market',value:available?priceText(row.price_usd):'—',change:available?row.change_24h_pct:null,
      note:available?`24h · ${time(row.as_of)}${stale?' · 历史快照':''}`:'报价暂缺',detail:`${market?.source||'EquationNews'} · 美元报价 · 滚动 24 小时涨跌 · ${time(row?.as_of)}${stale?' · 历史快照':''}`};
  });
  const category={'/nasdaq':'nasdaq_passive','/sp500':'sp500_passive','/active':'us_active'}[path];
  const funds=(board?.funds?.data||[]).filter(row=>!category||row.daily_board_category===category);
  const fundGroups=Object.keys(CATEGORY).map(key=>funds.filter(row=>row.daily_board_category===key).sort((a,b)=>a.code.localeCompare(b.code)));
  const fundRows=interleave(...fundGroups).slice(0,6).map(row=>{
    const model=fundOverview(row,{referenceDate:new Date(now)}),fresh=model.fresh&&!failed.board;
    const limit=!fresh?'限购待确认':model.status==='suspended'?'暂停申购':!model.subscribable?'额度待确认':model.status==='open'?model.limit:`限购 ${model.limit}`;
    const state=!fresh&&model.date?' · 历史快照':'';
    return {id:row.code,name:row.name,group:'etf',href:model.href,symbol:row.code,value:limit,kind:'quota',
      note:`${row.code} · 代销额度 · ${time(model.date)}${state}`,detail:`${row.name} · ${row.subscription_source_label||'东方财富基金接口'} · 代销 / 平台展示额度，非全部渠道 · ${time(model.date)}${state}`};
  });
  const etfRows=premiumOrder((board?.etfs?.data||[]).slice().sort((a,b)=>a.code.localeCompare(b.code))).slice(0,6).map(row=>{
    const view=etfPremiumView(row),available=view.available&&view.kind!=='unavailable'&&Boolean(view.quoteAsOf)&&Boolean(view.referenceAsOf);
    const stale=available&&(failed.board||['stale','misaligned'].includes(view.kind)||old(view.quoteAsOf,4,now));
    return {id:row.code,name:row.name,group:'etf',href:`/etf/${row.code}`,symbol:row.code,kind:'premium',
      value:view.alignment==='misaligned'?'日期错位':available?`${view.value<0?'折价':'溢价'} ${formatPercent(Math.abs(view.value),{showPlus:false})}`:'溢价待确认',
      note:`${row.code} · 价 ${day(view.quoteAsOf)} / 净值 ${day(view.referenceAsOf)}${stale?' · 历史参考':''}`,detail:`${row.name} · ${row.source||'ETF 快照'} · ${view.basisLabel} · 价格 ${beijingTime(view.quoteAsOf,{full:true})} / 净值 ${time(view.referenceAsOf)}${stale?' · 历史参考':''}`};
  });
  const fear=data?.sentiment?.at(-1),vix=sentiment?.vix,cnn=sentiment?.fear_greed;
  const fearRows=[
    ['VIX','VIX 恐慌指数',vix?.value,vix?.as_of||vix?.date,vix?.source,'/indices','波动率',7,failed.sentiment||vix?.status==='stale'||vix?.status==='partial'],
    ['CNN','美股恐惧贪婪',cnn?.score,cnn?.as_of,cnn?.source,'/indices','情绪',3,failed.sentiment],
    ['CRYPTO-FG','加密恐惧贪婪',fear?.value,fear?.as_of,market?.source,'/crypto?view=market','情绪',3,failed.crypto],
  ].map(([id,name,value,asOf,source,href,label,maxDays,fail])=>{
    const available=dated(value,asOf),stale=available&&(fail||old(asOf,maxDays,now));
    return {id,name,group:id==='CRYPTO-FG'?'crypto':'sentiment',href,symbol:id,value:available?`${Number(value.toFixed(2))}${id==='VIX'?'':` · ${rating(value)}`}`:'—',
      note:available?`${time(asOf)}${stale?' · 历史快照':` · ${label}`}`:'数据暂缺',detail:`${source||'来源待确认'} · ${label} · ${time(asOf)}${stale?' · 历史快照':''}`};
  });
  const etfItems=path==='/etf'?etfRows:category?fundRows:interleave(etfRows,fundRows);
  if(scope==='etf')return etfItems.length?etfItems:[{id:'etf-empty',name:'ETF / 基金额度与溢价',group:'etf',value:'等待快照',note:'查看完整产品清单',href:'/etf'}];
  if(scope==='stocks')return [...stockRows,...fearRows.slice(0,2)];
  if(scope==='crypto')return [...cryptoRows,fearRows[2]];
  return interleave(stockRows.filter(row=>row.group==='stocks'),cryptoRows,etfItems,stockRows.filter(row=>row.group==='metals'),fearRows);
}

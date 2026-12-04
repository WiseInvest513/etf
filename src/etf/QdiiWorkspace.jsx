import {useMemo,useState} from 'react';
import {useRiskSnapshots,drawdownTitle} from '../product/useRiskSnapshots.js';
import {formatPercent} from '../data/model.js';
import {fundOverview} from '../platform/overview-model.js';
import {subscriptionState} from '../product/product-detail-model.js';
import {beijingTime} from '../crypto/crypto-model.js';

const numeric=value=>Number.isFinite(value)?value:null;
const percent=value=><span className={numeric(value)===null?'':value>=0?'etf-positive':'etf-negative'}>{formatPercent(numeric(value))}</span>;
function subscription(fund){
  const overview=fundOverview(fund);
  const state=subscriptionState(fund),key=overview.fresh&&state!=='unknown'?state:'pending';
  return {key,label:{open:'开放申购',limited:'限额申购',suspended:'暂停申购',pending:'待确认'}[key],limit:overview.fresh?overview.limit:'待确认',date:overview.date};
}
const columns=[['code','代码'],['name','基金名称'],['fee_rate','运作费率'],['scale','规模(亿)'],['rolling_1y','近一年滚动'],['drawdown','近一年回撤'],['day_change','净值涨跌'],['daily_limit','申购上限'],['subscription','申购状态'],['nav','最新净值'],['valuation','参考估算'],['coverage','持仓覆盖']];
const columnWidths={code:74,name:154,fee_rate:64,scale:78,rolling_1y:90,drawdown:90,day_change:88,daily_limit:96,subscription:92,nav:86,valuation:130,coverage:82};
const compactLabels={fee_rate:'费率',rolling_1y:'1年收益',drawdown:'1年回撤',daily_limit:'额度',subscription:'状态',nav:'净值',valuation:'估算',coverage:'覆盖率'};
const fieldDateTitle=(fund,key)=>key==='scale'?`净资产规模 · 亿元 · 报告期 ${fund.scale_as_of||'待确认'}`:key==='rolling_1y'?`近一年滚动收益 · 截至 ${fund.rolling_1y_as_of||fund.nav_date||'待确认'}`:key==='day_change'?`净值涨跌 · ${fund.day_change_as_of||fund.nav_date||'待确认'}`:undefined;

export default function QdiiWorkspace({rows,access,search,onSearch,loading,snapshotStatus,marketAsOf,updatedAt,sessionLabel,onOpen,watchlist,onWatch,watchlistMode,onWatchlistMode,simpleMode,onSimpleMode,onExport,exporting,onDonate,dark,onTheme,children}){
  const [status,setStatus]=useState('all');
  const [sort,setSort]=useState({key:null,direction:-1});
  const risks=useRiskSnapshots(rows.map(fund=>fund.code));
  const visible=useMemo(()=>{
    let list=rows.map(fund=>({...fund,drawdown:risks[fund.code]?.data?.max_drawdown_1y??null,subscription:subscription(fund)}));
    if(watchlistMode)list=list.filter(fund=>watchlist.has(fund.code));
    if(status!=='all')list=list.filter(fund=>fund.subscription.key===status);
    if(sort.key)list.sort((a,b)=>{
      const limitValue=fund=>{const value=String(fund.subscription.limit);return /不限/.test(value)?Infinity:/\d/.test(value)?Number(value.replace(/[^\d.]/g,'')):null;};
      const av=sort.key==='daily_limit'?limitValue(a):a[sort.key],bv=sort.key==='daily_limit'?limitValue(b):b[sort.key];
      if(av==null)return bv==null?0:1;
      if(bv==null)return -1;
      return (typeof av==='number'&&typeof bv==='number'?av-bv:String(av?.label??av).localeCompare(String(bv?.label??bv),'zh-CN'))*sort.direction;
    });
    return list;
  },[rows,risks,watchlistMode,watchlist,status,sort]);
  const shownColumns=simpleMode?columns.filter(([key])=>['code','name','nav','valuation','coverage'].includes(key)):columns;
  const changeSort=key=>setSort(previous=>({key,direction:previous.key===key?-previous.direction:-1}));
  const snapshotLabel=loading?'读取中':snapshotStatus==='unavailable'?'估值待更新':snapshotStatus==='stale'?'历史快照':'估值已载入';
  const marketTime=marketAsOf?beijingTime(marketAsOf,{full:true}):'待确认';
  const snapshotTime=updatedAt?beijingTime(updatedAt,{full:true}):'待确认';
  const tableWidth=80+shownColumns.reduce((sum,[key])=>sum+columnWidths[key],0);
  return <div className={`qdii-v2-workspace ${dark?'is-dark':''}`}>
    <header className="pm-list-heading qdii-v2-heading">
      <div className="pm-list-title"><h1>QDII 估值</h1><span className="pm-result-count">{access.totalCount} 只</span><span className="qdii-v2-access">{access.isVip?'VIP · 完整查看':`免费 ${access.freeLimit}只`}</span><span className={`qdii-v2-snapshot is-${snapshotStatus}`} role="status">{snapshotLabel}</span><small title={`行情截至 ${marketTime}\n快照时间 ${snapshotTime}`}>行情 {marketTime}</small></div>
      <div className="pm-list-heading-actions"><button className="pm-button" onClick={onExport} disabled={exporting}>{exporting?'生成中…':'↓ 导出'}</button><button className="pm-button" aria-pressed={watchlistMode} onClick={onWatchlistMode}>☆ 自选</button><button className="pm-button" aria-pressed={simpleMode} onClick={onSimpleMode}>☷ 简约</button><button className="pm-button" onClick={onDonate}>☕ 赞赏</button><button className="pm-button" aria-label="切换表格主题" aria-pressed={dark} onClick={onTheme}>{dark?'☀':'☾'}</button></div>
    </header>
    <div className="pm-list-toolbar qdii-v2-controls"><div className="pm-list-search"><input aria-label="搜索主动QDII基金" value={search} onChange={event=>onSearch(event.target.value)} placeholder="搜索基金名称或代码…"/></div><div className="pm-list-status">{[['all','全部'],['open','开放'],['limited','限额'],['suspended','暂停'],['pending','待确认']].map(([key,label])=><button key={key} aria-pressed={status===key} onClick={()=>setStatus(key)}>{label}</button>)}</div></div>
    <div className="qdii-v2-table-scroll"><table className="qdii-v2-data-table" style={{minWidth:tableWidth}}><colgroup><col style={{width:80}}/>{shownColumns.map(([key])=><col key={key} style={{width:columnWidths[key]}}/>)}</colgroup><thead><tr><th scope="col" data-column="actions">操作</th>{shownColumns.map(([key,label])=><th scope="col" key={key} data-column={key} title={label} aria-sort={sort.key===key?(sort.direction===1?'ascending':'descending'):'none'}><button aria-label={`按${label}排序`} onClick={()=>changeSort(key)}>{compactLabels[key]||label}<span aria-hidden="true"> ↕</span></button></th>)}</tr></thead><tbody>{visible.map(fund=><tr key={fund.code}><td data-column="actions"><button className="qdii-v2-star" aria-label={`${watchlist.has(fund.code)?'取消关注':'关注'}${fund.name}`} aria-pressed={watchlist.has(fund.code)} onClick={event=>onWatch(fund.code,event)}>{watchlist.has(fund.code)?'★':'☆'}</button><button className="qdii-v2-detail" onClick={()=>onOpen(fund.code)}>详情</button></td>{shownColumns.map(([key])=><td key={key} data-column={key} title={fieldDateTitle(fund,key)}>{key==='code'?<button className="qdii-v2-code" onClick={()=>onOpen(fund.code)}>{fund.code}</button>:key==='name'?<button className="qdii-v2-name" title={fund.name} onClick={()=>onOpen(fund.code)}>{fund.name}</button>:key==='fee_rate'?(numeric(fund.fee_rate)===null?'—':`${fund.fee_rate}%`):key==='scale'?(numeric(fund.scale)===null?'—':fund.scale.toFixed(2)):key==='drawdown'?<span title={drawdownTitle(risks[fund.code])}>{numeric(fund.drawdown)===null?'待更新':percent(fund.drawdown)}</span>:key==='rolling_1y'||key==='day_change'?percent(fund[key]):key==='daily_limit'?<span title={`代销 / 平台 · ${fund.subscription.date||'日期待确认'}`}>{fund.subscription.limit}</span>:key==='subscription'?<span className={`qdii-v2-status is-${fund.subscription.key}`}>● {fund.subscription.label}</span>:key==='nav'?<span title={`净值日 ${fund.nav_date||'待确认'}`}>{numeric(fund.nav)===null?'—':fund.nav.toFixed(4)}</span>:key==='valuation'?<button className="qdii-v2-estimate" title={`${fund.valuation_label||'参考估算'} · ${fund.valuation_as_of||marketAsOf||'日期待确认'}`} onClick={()=>onOpen(fund.code)}>{percent(fund.valuation)}<small>{snapshotStatus==='stale'?'历史':'查看'} ↗</small></button>:key==='coverage'?<span className="qdii-coverage">{numeric(fund.coverage)===null?'—':`${fund.coverage.toFixed(1)}%`}</span>:null}</td>)}</tr>)}</tbody></table>{!visible.length&&<p className="pm-empty">{watchlistMode?'当前筛选中没有关注的基金':'没有符合条件的产品'}</p>}</div>
    <div className="qdii-v2-bottom"><span>参考估算 · 非官方净值</span><span>已显示 {visible.length}只 / 共 {access.totalCount}只</span></div>
    <details className="pm-list-notes qdii-v2-notes"><summary>估算口径与数据时点</summary><p>{snapshotLabel}{snapshotStatus==='stale'?' · 等待下一次有效更新':''} · 行情截至 {marketTime} · 快照时间 {snapshotTime} · {snapshotStatus==='stale'?'历史时段：':''}{sessionLabel}</p><p>根据最新已披露持仓的涨跌贡献加权估算，汇率影响单独核算。参考估算不等于官方净值；点击详情查看持仓覆盖、贡献明细与计算口径。净值、行情与持仓分别保留原始日期，2025年表现请在详情查看。</p></details>{children}
  </div>;
}

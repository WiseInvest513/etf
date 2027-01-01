import {Arrow} from '../platform/PlatformUI.jsx';
import {beijingTime} from '../crypto/crypto-model.js';
import {fundListAction} from '../tools/tool-routing.js';

export function FundListHeader({title,kind,count,timestamp,onFavorites,onCompare,compareCount}){
  const action=fundListAction(kind);
  const date=timestamp&&String(timestamp).includes('T')?beijingTime(timestamp,{full:true}):timestamp;
  return <header className="pm-list-heading">
    <div className="pm-list-title"><h1>{title.replace('对比','')}</h1><span className="pm-result-count">{count} 只</span><small title={timestamp}>截至 {date||'等待更新'}</small></div>
    <div className="pm-list-heading-actions"><a className="pm-daily-link" href={action.href}>{action.label}<Arrow/></a><button className="pm-button" onClick={onFavorites}><span aria-hidden="true">☆</span>我的自选</button><button className="pm-button" onClick={onCompare} disabled={compareCount<2} title={compareCount<2?'请先在列表选择至少两只产品':'查看已选择产品的对比'}><Arrow/>对比产品{compareCount>0?` (${compareCount})`:''}</button></div>
  </header>;

}

export function FundListNotes(){
  return <details className="pm-list-notes"><summary>数据口径与排序说明</summary><p>申购上限来自东方财富基金接口，属于代销/平台展示口径，不是全部渠道，不能当成直销额度。默认排序将暂停或额度明显不足的产品放在可买候选后面。净值、行情、规模与费用分别保留各自日期，完整字段说明可在表头查看。</p></details>;
}

export function FundListToolbar({search,status,quality,onSettings,viewAction}){
  return <div className="pm-list-toolbar"><div className="pm-list-search">{search}</div>{status&&<div className="pm-list-status">{status}</div>}{quality&&<div className="pm-list-quality">{quality}</div>}{onSettings&&<button className="pm-button pm-columns-button" onClick={onSettings}>⚙️ 列设置</button>}{viewAction}</div>;
}

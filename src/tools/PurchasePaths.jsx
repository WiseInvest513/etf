import { channelLogo } from '../platform/channel-logo.js';
import { useId, useState } from 'react';
import { Arrow } from '../platform/PlatformUI.jsx';
import { article, brands, cryptoAssets, exchanges, indices, series } from './purchase-path-data.js';

function Jump({ href, children, primary=false, className='', ...props }) {
  const external=href.startsWith('https://');
  return <a href={href} className={`pp-link ${primary?'wt-button wt-primary':''} ${className}`} {...(external?{target:'_blank',rel:'noopener noreferrer'}:{})} {...props}>{children}<Arrow external={external}/></a>;
}
function Brand({ id, size=32 }) {
  return <img className="pp-brand" src={channelLogo(id)} width={size} height={size} alt=""/>;
}
function Art({ kind, className='' }) {
  return <span aria-hidden="true" className={`pp-art pp-art-${kind} ${className}`}/>;
}
function Choices({ label, options, selected, onChange }) {
  return <div className="pp-choices" role="group" aria-label={label}>{options.map(([id,name])=><button type="button" key={id} aria-pressed={selected===id} onClick={()=>onChange(id)}>{name}</button>)}</div>;
}
function FlowTree({ labels, active=-1 }) {
  return <div className="pp-tree" aria-hidden="true">
    <svg viewBox="0 0 1000 70" preserveAspectRatio="none">{labels.map((label,i)=>{
      const x=(i+.5)*1000/labels.length;
      const path=`M500 0 V12 Q500 28 ${x<500?480:520} 28 H${x+(x<500?20:-20)} Q${x} 28 ${x} 48 V64`;
      const d=Math.abs(x-500)<1?'M500 0 V64':path;
      return <g key={label||i} className={active===i?'is-active':undefined}><path d={d}/><path d={`M${x-4} 59 L${x} 65 L${x+4} 59`} className="pp-tree-arrow"/><circle r="3.4" className="pp-flow-dot"><animateMotion dur="4s" begin={`-${i*1.2}s`} path={d} repeatCount="indefinite"/></circle></g>;
    })}</svg>
    {labels.some(Boolean)&&<div className="pp-branch-labels" style={{gridTemplateColumns:`repeat(${labels.length},1fr)`}}>{labels.map((label,i)=><span key={label||i}>{label}</span>)}</div>}
  </div>;
}
function MiniSteps({ steps }) {
  return <ol className="pp-mini-steps">{steps.map((step,i)=><li key={step}>{i>0&&<Arrow/>}<span>{step}</span></li>)}</ol>;
}
function DigitalRoutes() {
  return <details className="pp-digital"><summary><span className="pp-layers" aria-hidden="true">◇</span><b>已有稳定币？了解数字证券与代币化产品</b><Arrow/><span>BIT 证券账户与股票代币分开介绍，先看清持有的权利。</span></summary>
    <div className="pp-digital-options"><Jump href={brands.bit.href}><Brand id="bit"/><span><b>BIT 证券账户</b><small>账户结构、入金与证券划转</small></span></Jump><Jump href="/onchain"><span className="pp-brand-pair"><Brand id="binance"/><Brand id="bitget"/></span><span><b>代币化产品</b><small>了解发行、托管与赎回，不能等同股票份额</small></span></Jump></div>
  </details>;
}
function IndexPaths({ index, onBrokers, onTool }) {
  const [active,setActive]=useState(-1);
  const routes=[
    ...(index.otc?[{id:'otc',title:'场外基金',caption:'人民币申购',tone:'amber',art:'phone',asset:`境内${index.short}基金份额`,brand:'alipay',channels:'基金公司 · 银行',steps:['人民币','选择基金','申购确认'],note:'先看基金代码、A/C 类和申购额度。',href:brands.alipay.href,action:'查看场外教程',query:'quota',queryLabel:'查额度'}]:[]),
    {id:'exchange',title:'场内 ETF',caption:'境内证券账户',tone:'blue',art:'exchange',asset:'境内上市 ETF 份额',brand:'galaxy',channels:'等境内券商',steps:['证券账户','银证转账','场内买入'],note:'下单前核对跟踪指数与折溢价。',href:index.otc?brands.galaxy.href:'/guide?index=DJI',action:index.otc?'查看场内教程':'查看道指购买路径',query:index.otc?'premium':null,queryLabel:'查溢价'},
    {id:'us',title:'美股直购',caption:'合资格美股证券账户',tone:'teal',art:'passport',asset:`美国上市 ${index.id} 份额`,steps:['证券账户','同名入金',`搜索 ${index.id}`],action:'选择券商与教程'},
  ];
  return <>
    <div className="pp-path-heading"><h3>{index.id} / {index.name}，可以怎么购买？</h3><p>直接持有 {index.id} 与购买境内{index.short}基金，是不同的路径。</p></div>
    {!index.otc&&<p className="pp-coverage-note">道指当前展示站内已整理的场内 ETF 与美股直购路径，暂未收录对应场外路线。</p>}
    <div className="pp-target"><span className="pp-target-code">{index.id}</span><b>{index.name}</b></div>
    <FlowTree labels={routes.map(row=>row.id==='otc'?'境内基金':row.id==='exchange'?'境内 ETF':'美国上市 ETF')} active={active}/>
    <div className={`pp-routes pp-routes-${routes.length}`} onMouseLeave={()=>setActive(-1)} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))setActive(-1);}}>{routes.map((route,i)=><article key={route.id} className={`pp-route pp-tone-${route.tone}`} onMouseEnter={()=>setActive(i)} onFocus={()=>setActive(i)} data-active={active===i}>
      <header><div><h4>{route.title}</h4><span className="pp-caption">{route.caption}</span></div><Art kind={route.art}/></header>
      <p className="pp-obtained"><span aria-hidden="true">◇</span>买到：{route.asset}</p>
      {route.brand?<div className="pp-provider"><Jump href={brands[route.brand].href}><Brand id={route.brand} size={26}/>{brands[route.brand].name}</Jump><span>{route.channels}</span></div>:<div className="pp-provider pp-broker-preview"><div><span>港资券商</span><Jump href={brands.fosun.href}><Brand id="fosun" size={24}/>复星</Jump><Jump href={brands.chief.href}><Brand id="chief" size={24}/>致富</Jump></div><div><span>美资券商</span>{['ibkr','schwab','bbae'].map(id=><Jump key={id} href={brands[id].href}><Brand id={id} size={24}/>{id==='ibkr'?'盈透':id==='schwab'?'嘉信':'BBAE'}</Jump>)}</div></div>}
      <MiniSteps steps={route.steps}/>
      {route.note&&<p className="pp-card-note">{route.note}</p>}
      <div className="pp-card-actions">{route.href?<Jump href={route.href} primary>{route.action}</Jump>:<button type="button" className="wt-button wt-primary" onClick={onBrokers}>{route.action}<Arrow/></button>}{route.query&&<button className="pp-link" type="button" onClick={()=>onTool('availability',{mode:route.query,index:index.query})}>{route.queryLabel}<Arrow/></button>}</div>
    </article>)}</div>
    <DigitalRoutes/>
    <div className="pp-reading"><h3>{index.id==='DIA'?'继续了解道琼斯指数':'继续看图文教程'}</h3><div>{index.id==='QQQ'?<><Jump href={article('etf/nasdaq-100-investment-options?series=nasdaq-investing')}>纳斯达克怎么买？六类入口怎么选</Jump><Jump href={article('etf/nasdaq-100-buying-guide?series=nasdaq-investing')}>纳指从 0 到 1：开户、入金与下单图解</Jump></>:<>{index.id==='DIA'?<Jump href="/etf/encyclopedia?index=DJI">查看道琼斯指数百科</Jump>:<Jump href={article('etf/nasdaq-sp500-fund-selection')}>纳指与标普基金怎么选？</Jump>}<Jump href={`/guide?index=${index.id==='VOO'?'SPX':'DJI'}`}>查看{index.short}的详细购买路径</Jump></>}</div></div>
  </>;
}
function BrokerPaths({ index, kind }) {
  const groups=[
    {title:'港资券商',caption:'从开户材料到同名入金。',tone:'blue',art:'exchange',ids:['fosun','chief','giga'],note:'看清开户实体、交易权限与资金规则。',href:article('series/hk-stock-funding?stage=brokers#stage-brokers'),action:'查看港资券商路线'},
    {title:'美资券商',caption:'从账户结构到第一笔订单。',tone:'teal',art:'office',ids:['ibkr','schwab','bbae','firstrade'],note:'按本人资格核对开户、费用与可用市场。',href:article('cross-border/bbae-schwab-ibkr-comparison'),action:'比较账户与费用'},
  ];
  return <>
    <div className="pp-path-heading"><h3>购买{kind==='etf'?` ${index.id}`:'美股'}，先选证券账户。</h3><p>从开户、入金到第一笔订单，接上主站完整教程。</p></div>
    <ol className="pp-process pp-broker-process">{['选择证券账户','核对入金方式','查看买入教程'].map((label,i)=><li key={label}><span>{i+1}</span>{label}</li>)}</ol>
    <div className="pp-broker-grid">{groups.map(group=><section key={group.title} className={`pp-broker-card pp-tone-${group.tone}`}><header><div><h3>{group.title}</h3><p>{group.caption}</p></div><Art kind={group.art}/></header>
      <div className="pp-broker-list">{group.ids.map(id=><Jump key={id} href={brands[id].href} className="pp-broker-row"><Brand id={id}/><b>{brands[id].name}</b><span>{brands[id].action||'开户与入金教程'}</span></Jump>)}</div>
      <footer><p>{group.note}</p><Jump href={group.href} primary>{group.action}</Jump></footer>
    </section>)}</div>
    <div className="pp-bit"><Brand id="bit"/><b>数字证券账户 · BIT</b><p>先了解证券账户结构与资金划转，再阅读开户教程。</p><Jump href={brands.bit.href}>查看 BIT 教程</Jump></div>
    <div className="pp-next"><h3>开好账户以后，下一步是什么？</h3><Jump href={article('series/us-stock-funding')}>01 银行与入金准备</Jump><Jump href={article('us-stocks/first-order')}>02 第一笔美股订单</Jump><Jump href={article('us-stocks/settlement-and-withdrawal')}>03 卖出、结算与提现</Jump><Jump href={series.stocks}>美股从 0 到 1 · 完整学习路线</Jump></div>
  </>;
}
function CryptoPaths({ asset, onTool }) {
  const [active,setActive]=useState(-1);
  return <>
    <div className="pp-path-heading"><h3>买 {asset.id}，从平台到现货交易。</h3><p>先了解平台与资金入口，再按教程完成第一笔现货交易。</p></div>
    <div className="pp-target pp-crypto-target">{asset.id==='BTC'?<Art kind="bitcoin"/>:<img className="pp-eth-art" src={asset.icon} alt="" width="64" height="64"/>}<b>{asset.id} · {asset.name}</b></div>
    <FlowTree labels={exchanges.map(()=>null)} active={active}/>
    <div className="pp-exchanges" onMouseLeave={()=>setActive(-1)} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))setActive(-1);}}>{exchanges.map((exchange,i)=><article className={`pp-exchange pp-tone-${exchange.tone}`} key={exchange.id} onMouseEnter={()=>setActive(i)} onFocus={()=>setActive(i)} data-active={active===i}>
      <header><Brand id={exchange.id} size={40}/><h4>{brands[exchange.id].name}</h4></header><ol>{exchange.steps.map((step,j)=><li key={step}><span>{String(j+1).padStart(2,'0')}</span>{step}</li>)}</ol>{exchange.note&&<p className="pp-card-note">ⓘ {exchange.note}</p>}<Jump href={brands[exchange.id].href} primary>{exchange.action}</Jump>
    </article>)}</div>
    <div className="pp-next pp-crypto-next"><h3>第一次购买，顺着这条线看。</h3><ol className="pp-process">{['了解资格与账户','核对资金入口','学会现货下单','决定保管方式'].map((label,i)=><li key={label}><span>{String(i+1).padStart(2,'0')}</span>{label}</li>)}</ol><div><Jump href={series.crypto}>阅读加密入门系列</Jump><button type="button" className="pp-link" onClick={()=>onTool('crypto')}>算一笔买币与提币成本<Arrow/></button></div></div>
    <div className="pp-custody"><Art kind="wallet"/><div><h3>买到以后，放哪里？</h3><p>服务范围与可用产品因地区和账户而异。</p></div><Jump href={article('crypto/exchange-account-security?series=crypto-basics')}>留在交易所：了解账户安全</Jump><Jump href={article('crypto/transfer-networks?series=crypto-basics')}>转入自己的钱包：学习网络、地址与备份</Jump></div>
  </>;
}
export default function PurchasePaths({ onTool, initialCategory = 'indices' }) {
  const [category,setCategory]=useState(initialCategory);
  const [ticker,setTicker]=useState('QQQ');
  const [stockKind,setStockKind]=useState('shares');
  const [crypto,setCrypto]=useState('BTC');
  const panelId=useId();
  const index=indices.find(item=>item.id===ticker);
  return <div className="pp-purchase">
    <div className="pp-selection-bar">
      <div className="pp-toolbar"><h2>购买路径</h2><div className="wt-tabs pp-categories" role="group" aria-label="购买资产类别">{[['indices','ETF 与指数'],['stocks','美股'],['crypto','加密资产']].map(([id,label])=><button type="button" key={id} aria-pressed={category===id} aria-controls={panelId} onClick={()=>setCategory(id)}>{label}</button>)}</div></div>
      <div className="pp-product-choices">
      {category==='stocks'&&<Choices label="美股产品类型" options={[["shares","美股个股"],["etf","美国上市 ETF"]]} selected={stockKind} onChange={setStockKind}/>}
      {(category==='indices'||category==='stocks'&&stockKind==='etf')&&<Choices label="目标指数产品" options={indices.map(item=>[item.id,`${item.id} · ${item.short}`])} selected={ticker} onChange={setTicker}/>}
      {category==='crypto'&&<Choices label="加密资产" options={cryptoAssets.map(item=>[item.id,<><img key="icon" src={item.icon} width="20" height="20" alt=""/>{item.id} · {item.name}</>])} selected={crypto} onChange={setCrypto}/>}
      </div>
    </div>
    <div id={panelId} className="pp-state" key={category}>
      <span className="pp-sr-only" role="status">{category==='indices'?`${ticker} 购买路径`:category==='stocks'?`${stockKind==='etf'?ticker:'美股'}证券账户教程`:`${crypto} 购买路径`}</span>
      {category==='indices'?<IndexPaths key={ticker} index={index} onBrokers={()=>{setStockKind('etf');setCategory('stocks');}} onTool={onTool}/>:category==='stocks'?<BrokerPaths index={index} kind={stockKind}/>:<CryptoPaths key={crypto} asset={cryptoAssets.find(item=>item.id===crypto)} onTool={onTool}/>}
    </div>
    <p className="pp-service-note">服务资格、开户与资金规则请在对应教程核对。</p>
  </div>;
}

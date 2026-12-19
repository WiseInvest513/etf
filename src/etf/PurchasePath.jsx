import {useState} from 'react';
import {Arrow} from '../platform/PlatformUI.jsx';
import {fundOverview} from '../platform/overview-model.js';
import {indexContent,encyclopediaHref} from './index-content.js';
import {IndexSelector} from './ReferencePortfolio.jsx';
import './etf-research.css';

const REFERENCES={NDX:'https://www.invesco.com/qqq-etf/en/home.html',SPX:'https://investor.vanguard.com/investment-products/etfs/profile/voo',DJI:'https://www.ssga.com/us/en/intermediary/etfs/state-street-spdr-dow-jones-industrial-average-etf-trust-dia'};
const METHODS=[
  {key:'otc',title:'场外 QDII',caption:'银行、基金公司或代销平台',color:'#d88a3a',steps:['确认跟踪指数、A/C份额与销售渠道','核对该渠道当日额度，提交申购或定投','按基金公告等待份额确认，留意净值日期'],pros:['使用人民币申购，操作入口较熟悉','按基金净值确认份额，不按盘口追价','便于设置定投和管理长期持仓'],cons:['可能限额或暂停，代销与直销规则可不同','确认与赎回到账有时差，另看申赎费用'],cta:'查看场外基金'},
  {key:'exchange',title:'场内 ETF',caption:'A股证券账户 · 人民币交易',color:'#4164ed',steps:['在证券账户核对产品代码与跟踪指数','比较价格、净值/IOPV的时点和溢价','查看盘口与买卖价差，按交易规则下单'],pros:['交易时段内可按市场价格买卖','不依赖场外代销申购额度成交','价格、成交额与盘口可一起核对'],cons:['溢价回落可拖累收益，不能只看指数涨跌','境内外交易时间不同，参考净值可能滞后'],cta:'查看场内 ETF'},
  {key:'us',title:'美股直购',caption:'支持美股的证券账户 · 美元交易',color:'#369b91',steps:['确认居住地资格、开户材料和资金用途规则','按账户规则完成入金、税务表格及货币兑换','核对ETF代码、交易时段与盘口后下单'],pros:['直接交易美国市场的指数ETF','可比较不同发行人的费用与交易流动性','持仓、分红和交易记录在证券账户内管理'],cons:['存在账户、入金、汇兑及税务处理成本','开户和资金使用受地区与监管规则约束'],cta:'阅读券商教程'},
];
const COSTS=[['场外 QDII','管理费 + 托管费，C类另看销售服务费','申购折扣、赎回费、持有期限门槛','申赎净值日、确认与到账时间'],['场内 ETF','基金运作费率，在净值中计提','佣金、最低收费、买卖价差与折溢价','盘口、成交额、价格和参考净值各自时点'],['美股直购','底层ETF年费，查发行方公告','账户/交易/汇兑/转账费用及适用税费','开户资格、交易规则、订单有效期与资金用途']];
export function RouteIcon({kind}){
  return <svg viewBox="0 0 32 32" aria-hidden="true">{kind==='otc'?<><rect x="8" y="3" width="16" height="26" rx="3"/><path d="M13 7h6M14 25h4"/></>:kind==='exchange'?<><path d="m3 11 13-8 13 8H3ZM4 27h24M7 24V14m6 10V14m6 10V14m6 10V14"/></>:<><circle cx="16" cy="16" r="13"/><ellipse cx="16" cy="16" rx="6" ry="13"/><path d="M3 16h26M6 9h20M6 23h20"/></>}</svg>;
}
function ProductExamples({method,index,funds,etfs,status}){
  if(method==='us')return <div className="er-route-product"><b>对应产品 · {index.name}</b><a href={REFERENCES[index.key]} target="_blank" rel="noopener noreferrer">{index.ticker} · 美国市场ETF<span>发行方说明 ↗</span></a><small>费率、份额交易规则和订单最低额分别以发行人与账户规则为准。</small></div>;
  const list=method==='otc'?funds:etfs.filter(row=>index.key==='NDX'?/纳斯达克|纳指|NASDAQ|NDX/i.test(`${row.name} ${row.tracking_index}`):index.key==='SPX'?/标普.*500|S&P.*500|SPX/i.test(`${row.name} ${row.tracking_index}`):/道琼斯|道指|DJI/i.test(`${row.name} ${row.tracking_index}`));
  const examples=[...list].sort((a,b)=>String(a.code).localeCompare(String(b.code))).slice(0,2);
  return <div className="er-route-product"><b>{index.name} · 列表样例</b>{examples.length?examples.map(row=>{
    const overview=fundOverview(row);
    return <a key={row.code} href={`/${method==='otc'?'fund':'etf'}/${row.code}`}><strong>{row.code}</strong><span>{method==='otc'?overview.label:'场内交易'} · 运作费率 {Number.isFinite(row.fee_rate)?`${row.fee_rate}%`:'待更新'}</span></a>;
  }):<small role="status">{status==='loading'?'正在读取当前产品清单…':status==='error'?'产品清单暂时无法读取，请稍后进入列表重试。':'当前清单没有对应产品，请勿套用其他指数代码。'}</small>}<small>按代码顺序展示，不代表推荐。{method==='otc'?'申购上限属于代销/平台口径，请进入清单查看对应渠道与日期。':'场内价格可能偏离净值，进入清单核对折溢价及两侧日期。'}</small></div>;
}

export default function PurchasePath({children,fundsByIndex={},etfs=[],fundStatusByIndex={},etfStatus}){
  const initial=new URLSearchParams(window.location.search).get('index');
  const [selected,setSelected]=useState(['NDX','SPX','DJI'].includes(initial)?initial:'NDX');
  const index=indexContent(selected);
  const choose=key=>{setSelected(key);const url=new URL(window.location.href);url.searchParams.set('index',key);window.history.replaceState(window.history.state,'',url);};
  return <div className="etf-purchase-page er-purchase"><header className="er-page-heading"><div><h1>选择购买路径</h1><p>从同一个指数，比较账户、费用与操作方式。</p></div><a href="/tools?view=cost">计算买入成本<Arrow/></a></header>
    <div className="er-purchase-selector"><IndexSelector selected={selected} onChange={choose}/><div className="er-purchase-context"><b>{index.name} · {index.ticker}</b><a href={encyclopediaHref(selected)}>查看完整百科<Arrow/></a></div></div>
    <div className="er-route-grid">{METHODS.map(method=><article className="er-panel er-route-card" key={method.key} style={{'--route':method.color}}><header><RouteIcon kind={method.key}/><div><h2>{method.title}</h2><p>{method.caption}</p></div></header><div className="er-route-card-body"><ProductExamples method={method.key} index={index} funds={fundsByIndex[selected]||[]} etfs={etfs} status={method.key==='exchange'?etfStatus:fundStatusByIndex[selected]}/><section className="er-route-block"><h3>操作步骤</h3><ol>{method.steps.map(step=><li key={step}>{step}</li>)}</ol></section><section className="er-route-block"><h3>使用特点</h3><ul>{method.pros.map(text=><li key={text}><i aria-hidden="true">✓</i>{text}</li>)}</ul></section><section className="er-route-block"><h3>需要权衡</h3><ul>{method.cons.map(text=><li key={text} className="is-tradeoff"><i aria-hidden="true">−</i>{text}</li>)}</ul></section></div><a href={method.key==='otc'?index.key==='DJI'?'/etf':index.list:method.key==='exchange'?'/etf':'https://www.wise-invest.org/articles/cross-border/fosun-securities-account'} target={method.key==='us'?'_blank':undefined} rel={method.key==='us'?'noopener noreferrer':undefined}>{method.cta}<Arrow/></a></article>)}</div>
    <section className="er-panel"><header className="er-section-heading"><h2>费用对比：看总成本，而不只看一个费率</h2></header><div className="er-table-scroll"><table className="er-table"><thead><tr><th>购买路径</th><th>持续持有费用</th><th>交易与其他费用</th><th>操作前重点核对</th></tr></thead><tbody>{COSTS.map(row=><tr key={row[0]}>{row.map((text,i)=><td key={i}>{text}</td>)}</tr>)}</tbody></table></div></section>
    <section className="er-panel"><header className="er-section-heading"><h2>操作前核对</h2></header><div className="er-cost-checks"><div><h3>1. 费用与持有期限</h3><p>把申赎费、年费、交易费、汇兑和价差放在同一持有期比较。A/C类别的临界点随折扣与产品规则变化。</p></div><div><h3>2. 报价与跟踪口径</h3><p>确认买到的是目标指数，分别看行情日、净值日与持仓报告期。高溢价不能等同于基金本身多赚了收益。</p></div><div><h3>3. 账户与资金规则</h3><p>账户资格和资金用途需分别满足规则。境内个人便利化购汇不得用于境外证券投资。<a href="https://www.safe.gov.cn/shanghai/2019/1213/1198.html" target="_blank" rel="noopener noreferrer">外汇管理局说明 ↗</a></p></div></div></section>
    <nav className="er-panel er-purchase-tools" aria-label="继续比较"><b>继续比较</b><a href="/tools?view=cost">买入成本计算<Arrow/></a><a href="/tools?view=query&kind=funds">今日代销额度<Arrow/></a><a href="/etf?sort=premium&direction=desc">今日场内溢价<Arrow/></a><a href="/onchain">了解代币化ETF<Arrow/></a></nav>
    {children&&<section className="er-guide-resources">{children}</section>}
  </div>;
}

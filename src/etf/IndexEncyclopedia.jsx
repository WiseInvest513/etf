import {useState} from 'react';
import {Arrow,BrandIcon} from '../platform/PlatformUI.jsx';
import {indexContent} from './index-content.js';
import {useReferencePortfolios} from './useReferencePortfolios.js';
import {IndexSelector,PortfolioGraphic} from './ReferencePortfolio.jsx';
import IndexHistory from './IndexHistory.jsx';
import './etf-research.css';

const READING={
  NDX:{since:'1985年1月31日',coverage:'100家大型非金融企业',
    paragraphs:['纳斯达克100追踪在纳斯达克上市的大型非金融企业。它按上市地点和指数规则选样，不是美国全部科技公司的名单，也不等同于覆盖更多股票的纳斯达克综合指数。成分可以包含科技、通信、消费、医疗等行业，金融企业被排除。',
      '指数采用修正市值加权。公司的市值决定初始影响力，再按规则进行权重调整、定期重组与再平衡。因此，买入跟踪基金，得到的是一组不断更新的企业，而不是把资金平均分给100家公司。',
      '成长企业的盈利预期和估值会同时影响价格。少数大型公司的权重较高，对利率、盈利或技术竞争的判断变化，可能使指数出现很深、很长的回撤。长期上涨和高点买入后等待多年可以同时发生。'],
    mechanics:'修正市值加权保留大公司的较大影响，同时设置集中度调整规则。成分调整、权重限制和执行日期以 Nasdaq 最新方法文件为准，不能从名称“100”推断等权或低风险。',
    watch:['集中度：不仅数公司，还要看前十大权重与共同的盈利驱动。','估值敏感性：增长预期落空或折现率变化，可能放大波动。','基金差异：QQQ、国内QDII与联接基金的费用、汇率和跟踪偏离各不相同。']},
  SPX:{since:'1957年3月4日',coverage:'约500家美国大型企业',
    paragraphs:['标普500衡量美国大型上市公司的表现，覆盖约80%的可投资市值。它跨越多个行业，常被用来观察美国大盘股，但没有覆盖所有美国股票，也不能代表小盘股或整个全球股市。',
      '指数采用自由流通市值加权。可供投资者交易的股份与股价共同决定权重，并由指数委员会依据规模、流动性、盈利等纳入规则维护。它并非简单按总市值取前500名；股份类别也可能使证券数量多于公司数量。',
      '行业覆盖更广有助于分散单一企业风险，却不能消除系统性下跌。大型企业占比上升时，指数仍可能集中于少数共同驱动因素。2000年与2007年的前高经历不同的回本过程，下方按统一日收盘口径逐段展示。'],
    mechanics:'自由流通调整后的市值决定成分影响力；委员会按资格标准维护成分。盈利、流动性、公众持股等要求与调整规则，详见 S&P Dow Jones Indices 官方方法。',
    watch:['大盘集中度：行业多，不代表每个行业的资金权重相同。','经济与盈利：衰退、利润率压缩和估值下调可共同影响指数。','回报口径：价格指数不含股息；基金净值、总回报指数与美元/人民币收益不可混用。']},
  DJI:{since:'1896年5月26日',coverage:'30家美国蓝筹企业',
    paragraphs:['道琼斯工业平均指数由30家美国蓝筹企业组成，覆盖多个行业，但不包括运输与公用事业。它历史悠久，适合观察一组大型成熟企业的变化；“工业”这一名称不意味着今天的成分只有制造业。',
      '它采用价格加权，而非市值加权。其他条件相同时，股价更高的公司对点位变动的影响更大；拆股和成分变化通过除数调整维持指数连续性。企业规模最大，并不一定在道琼斯中占比最高。',
      '30家公司提供简洁的蓝筹视角，但样本数量较少，编制方式与标普500、纳指100明显不同。同一天三个指数涨跌不一致，可能源自成分和权重差异，不能直接理解为某个指数的数据有错。'],
    mechanics:'将成分股价格合计后按指数除数计算；除数随拆股、替换等事件调整。比较时应关注价格权重与成分选择，不能套用市值加权指数的解释。',
    watch:['样本范围：只有30家公司，不是美国股市的完整缩影。','价格权重：高股价成分影响更大，权重与公司总市值不同。','历史完整性：40年图包含1987年股灾，早期与近期来源分别标明。']},
};

export default function IndexEncyclopedia(){
  const requested=new URLSearchParams(window.location.search).get('index');
  const [selected,setSelected]=useState(READING[requested]?requested:'NDX');
  const refs=useReferencePortfolios(),index=indexContent(selected),reading=READING[selected];
  const choose=key=>{setSelected(key);const url=new URL(window.location.href);url.searchParams.set('index',key);window.history.replaceState(window.history.state,'',url);};
  return <main className="etf-v2-page er-page">
    <header className="er-page-heading"><div><h1>ETF 百科</h1><p>认识指数，读懂增长、回撤与等待的代价。</p></div><a href="/learn/etf">继续学习<Arrow/></a></header>
    <div className="er-index-nav"><IndexSelector selected={selected} onChange={choose}/><nav aria-label="百科章节"><a href="#history">40年历史</a><a href="#holdings">核心持仓</a><a href="#methodology">编制与风险</a></nav></div>
    <section className="er-panel er-index-intro"><div><h2><BrandIcon symbol={index.symbol}/>{index.name}</h2>{reading.paragraphs.slice(0,2).map(text=><p key={text}>{text}</p>)}</div><aside><dl><div><dt>指数起点</dt><dd>{reading.since}</dd></div><div><dt>覆盖对象</dt><dd>{reading.coverage}</dd></div><div><dt>编制方法</dt><dd>{index.method}</dd></div><div><dt>参考 ETF</dt><dd><BrandIcon symbol={index.ticker}/>{index.ticker}</dd></div></dl><a href={index.sourceUrl} target="_blank" rel="noopener noreferrer">{index.source} 编制说明 ↗</a><small>指数是衡量工具；ETF 是可交易的基金产品，两者的历史长度和收益口径不同。</small></aside></section>
    <IndexHistory key={selected} index={index}/>
    <section className="er-panel er-holdings-section" id="holdings"><header className="er-section-heading"><h2>核心持仓参考</h2><span>{index.ticker} · 发行方披露</span></header><PortfolioGraphic key={selected} resource={refs[selected]}/></section>
    <section className="er-panel er-methodology" id="methodology"><div><h2>权重如何影响表现？</h2><p>{reading.mechanics}</p><p>{reading.paragraphs[2]}</p><p>{index.risk}</p><a href={index.sourceUrl} target="_blank" rel="noopener noreferrer">阅读最新编制规则 ↗</a></div><div><h2>持有之前，重点看什么？</h2><ul>{reading.watch.map(text=><li key={text}>{text}</li>)}</ul></div></section>
    <section className="er-next"><div><h2>从指数走向具体产品</h2><p>再比较费率、额度、折溢价、账户和持有方式。</p></div><a className="pm-button" href={index.list}>查看相关基金<Arrow/></a><a className="pm-button" href={`/guide?index=${index.key}`}>比较购买路径<Arrow/></a></section>
  </main>;
}

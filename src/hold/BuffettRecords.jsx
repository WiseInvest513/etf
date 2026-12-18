import {Panel} from '../platform/PlatformUI.jsx';
import {compare,money,quarter} from './holdings-model.js';
import {companyHref,num} from './hold-utils.js';
import {weightText} from './hold-view-model.js';
import {Change,External} from './HoldVisuals.jsx';
import './buffett-records.css';

const letter='https://www.berkshirehathaway.com/letters/2022ltr.pdf';
const energyFiling='https://www.sec.gov/Archives/edgar/data/928576/000108131625000010/bhe-20250331.htm';

function appleStory(row){
  if(row?.state==='unchanged'&&row.weight!=null&&row.priorWeight!=null){
    return '伯克希尔连续两季持有 '+num(row.shares)+' 股苹果。上季仓位为 '+weightText(row.priorWeight)+'，本季为 '+weightText(row.weight)+'。股数相同时，股价和组合总市值的变化也会影响仓位。';
  }
  if(row&&['increase','decrease'].includes(row.state)){
    return '苹果的申报股数从上季的 '+num(row.priorShares)+' 股变为本季的 '+num(row.shares)+' 股。两份报告记录了期末持股数量，具体交易日期和成交价格仍需其他资料核实。';
  }
  return '13F 可以用来跟踪苹果在伯克希尔组合里的仓位。逐笔成交价、历史成本和累计分红超出了这份季度申报的范围。';
}

export function BuffettRecords({fund}){
  if(fund.id!=='buffett')return null;
  // Always use the complete stock comparison, independent of kind or search on the table above.
  const rows=compare(fund.current,fund.previous,'STOCK');
  const bySymbol=new Map(rows.filter(r=>r.ticker).map(r=>[r.ticker,r]));
  const period=quarter(fund.currentReportDate);
  const records=[
    {ticker:'KO',name:'可口可乐',date:'1994 年 8 月',source:letter+'#page=3',label:'2022 年股东信',
      heading:'从买入到完成建仓，花了七年',
      text:'伯克希尔花了约 13 亿美元买入 4 亿股可口可乐。1994 年收到的现金股息为 7,500 万美元，到 2022 年，一年的股息已增至 7.04 亿美元。'},
    {ticker:'AXP',name:'美国运通',date:'1995 年',source:letter+'#page=4',label:'2022 年股东信',
      heading:'股息是怎么变的？',
      text:'伯克希尔在 1995 年基本完成建仓，同样花了约 13 亿美元。巴菲特在 2022 年股东信中写道，这笔投资每年的股息从 4,100 万美元增至 3.02 亿美元。'},
    {ticker:'AAPL',name:'苹果',date:period,source:fund.current?.sources?.[0]?.url,label:'本季 SEC 申报',
      heading:'把持股数量和仓位放在一起看',text:appleStory(bySymbol.get('AAPL'))},
    {ticker:'1211.HK',name:'比亚迪',date:'2025 年第一季度',source:energyFiling,label:'BHE · 2025 Q1 10-Q',
      heading:'这笔港股投资，在哪份报告里看？',
      text:'伯克希尔能源公司（BHE）在季报附注 4 中列出了比亚迪普通股投资。2024 年末账面余额为 4.15 亿美元，到 2025 年 3 月末已归零。'},
  ];
  return <Panel title="巴菲特的投资案例" className="hold-buffett-records" action={<span className="hold-category">伯克希尔 · {period}</span>}>
    {records.map(({ticker,name,date,source,label,heading,text},i)=>{
      const row=bySymbol.get(ticker);
      const hongKong=ticker==='1211.HK';
      const showValue=fund.current&&row&&row.state!=='omitted';
      const identity=<>{name}<small>{ticker}</small></>;
      return <article key={ticker} className="hold-buffett-record">
        <div className="hold-record-identity">
          <span aria-hidden="true">0{i+1}</span>
          <div><span>{date}</span><h3>{row?<a href={companyHref(ticker)}>{identity}</a>:identity}</h3></div>
        </div>
        <div className="hold-record-story">
          <h4>{heading}</h4><p>{text}</p>
          {source&&<External href={source}>{label}</External>}
          {row&&<a href={companyHref(ticker)}>查看持有机构 →</a>}
        </div>
        <div className="hold-record-metrics">
          {hongKong?<><span>BHE 披露状态</span><strong>已退出</strong><span>截至 2025-03-31</span></>:<>
            <span>本季申报市值</span>
            <strong>{showValue?money(row.value):'—'}</strong>
            <div>{showValue&&<span>仓位 {weightText(row.weight)}</span>}
              {fund.current&&row?<span>股数 <Change row={row}/></span>:<span>{fund.current?'本季未披露':'暂无本季报告'}</span>}
            </div>
          </>}
        </div>
      </article>;
    })}
    <p className="hold-note">本季市值和仓位来自伯克希尔的股票与 ETF 申报，港股案例单列。历史成本与股息沿用原始披露口径。</p>
  </Panel>;
}

import { channelLogo } from '../platform/channel-logo.js';
import { useState } from 'react';
import PlatformIcon from '../platform/PlatformIcon.jsx';
import artwork from './ipo-art.svg?no-inline';
import './ipo-icons.css';

export function IPOArt({ kind }) {
  return <svg className="ipo-art" aria-hidden="true" focusable="false" viewBox="0 0 48 48">
    <use href={artwork+'#'+kind}/>
  </svg>;
}

// Use the platform glyphs wherever possible, extending only the missing actions and metrics.
const extra = {
  compare:'M8 4v16H3V4zM21 4v16h-5V4zM12 3v18',
  refresh:'M20 10a8.3 8.3 0 0 0-14-4L3 9m0-5v5h5m-4 5a8.3 8.3 0 0 0 14 4l3-3m0 5v-5h-5',
  expand:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  back:'m10 5-7 7 7 7M3 12h18',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 6v6l4 2',
  price:'M3 3h9l10 10-9 9L3 12zM7 7h1v1H7z',
  units:'m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  wallet:'M4 7V5l14-2v4M4 7h17v14H3V7zm17 4h-6v6h6',
  percent:'M5 19 19 5M10 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0M20 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  target:'M21 12a9 9 0 1 1-9-9m5 9a5 5 0 1 1-5-5m0 5 9-9m-4 0v4h4',
  map:'M3 4h18v16H3zM13 4v16m0-7h8',
  stage:'M4 21V4q4-3 8-1t8 0v10q-4 2-8 0t-8 1',
  health:'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
  factory:'M3 21V3h4l1 10 6-5v5l7-5v13zM7 17h1m4 0h1m4 0h1',
  auto:'M3 11l3-6h12l3 6v7H3zm0 0h18M6 15h2m8 0h2M5 18v2m14-2v2',
  screen:'M2 4h20v13H2zM12 17v4M7 21h10m-6-13-3 3 3 3m3-6 3 3-3 3',
  close:'M6 6l12 12M6 18 18 6',
};

export function IPOIcon({ type, tone }) {
  return <i className="ipo-icon" data-tone={tone} aria-hidden="true">
    {extra[type] ? <svg viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.85" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={extra[type]}/>
    </svg> : <PlatformIcon type={type}/>}
  </i>;
}

// Category symbols are illustrative, never used as an unverified company logo.
const sectors = [
  [/空白支票|特殊目的收购|SPAC/i, 'network','violet'],
  [/半导体|芯片|电子设备|集成电路/, 'chip','blue'],
  [/医疗|医药|药品|药物|制药|生物|保健|制剂/, 'health','teal'],
  [/银行|金融|证券|保险|信托/, 'macro','amber'],
  [/航空航天|飞机/, 'plane','blue'],
  [/机器人/, 'robot','violet'],
  [/汽车/, 'auto','blue'],
  [/软件|计算机|数据处理|资讯科技|信息技术/, 'screen','violet'],
  [/锂电|电池/, 'battery','teal'],
  [/电气|电力|能源/, 'power','amber'],
  [/化学|化工|研究和试验/, 'atom','teal'],
  [/工业|制造|材料|金属|矿石/, 'factory','blue'],
  [/零售|消费|食物|批发/, 'buy','amber'],
];

export function IssuerMark({ record, compact = false }) {
  const [failedLogo,setFailedLogo] = useState(null);
  const logo = record.logo && failedLogo !== record.logo;
  const industry = record.industry || record.securityType || '';
  const [,type,tone] = sectors.find(([pattern])=>pattern.test(industry)) || [null,'companies','blue'];
  return <span className={'ipo-mark'+(compact?' is-compact':'')+(logo?' has-image':' is-sector')} data-tone={logo ? undefined : tone}
    title={logo ? undefined : record.industry || undefined} aria-hidden="true">
    {logo ? <img alt="" src={record.logo} onError={()=>setFailedLogo(record.logo)}/> : <IPOIcon type={type}/>}
  </span>;
}

const guideMarks = {
  'tengda-broker':'giga', zhifu:'chief', 'futu-broker':'fosun', 'ifas-fuxing':'fosun',
};
export function GuideMark({ id }) {
  return guideMarks[id] ? <img className="ipo-guide-logo" width="26" height="26" alt=""
    src={channelLogo(guideMarks[id])}/>
    : <IPOIcon type={id==='stablestock'?'shield':'learn'} tone={id==='stablestock'?'amber':'blue'}/>;
}

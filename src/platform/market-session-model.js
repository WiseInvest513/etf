const PHASES={pre_market:'美股盘前',regular:'美股盘中',post_market:'美股盘后',overnight:'美股夜盘',closed:'美股休市',unknown:'时段待确认'};
const END_LABELS={pre_market:'距常规开盘',regular:'距常规收盘',post_market:'距盘后结束',overnight:'距盘前开始'};
const START_LABELS={pre_market:'距盘前开始',regular:'距常规开盘',post_market:'距盘后开始',overnight:'距夜盘开始'};
const unknown=()=>({phase:'unknown',label:PHASES.unknown,target:null,countdownLabel:'正在核对交易日历',note:''});

export function resolveMarketSession(data,now){
  if(!data||!Number.isFinite(now)||!Array.isArray(data.periods))return unknown();
  const start=Date.parse(data.valid_from),end=Date.parse(data.valid_until);
  if(!Number.isFinite(start)||!Number.isFinite(end)||now<start||now>=end)return unknown();
  const periods=data.periods.filter(period=>PHASES[period.phase]&&Number.isFinite(Date.parse(period.start))&&Date.parse(period.end)>Date.parse(period.start));
  const current=periods.find(period=>Date.parse(period.start)<=now&&now<Date.parse(period.end));
  if(current)return {phase:current.phase,label:PHASES[current.phase],target:Date.parse(current.end),countdownLabel:END_LABELS[current.phase],note:current.early_close?'提前收市日':current.phase==='overnight'?`交易日 ${current.trading_date}`:'',tradingDate:current.trading_date};
  const next=periods.find(period=>Date.parse(period.start)>now);
  if(!next)return unknown();
  return {phase:'closed',label:PHASES.closed,target:Date.parse(next.start),countdownLabel:START_LABELS[next.phase],note:data.today?.note||'',tradingDate:next.trading_date};
}

export function clockParts(now,timeZone){
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23',timeZoneName:'short'}).formatToParts(now).map(part=>[part.type,part.value]));
  return {date:`${parts.year}-${parts.month}-${parts.day}`,time:`${parts.hour}:${parts.minute}:${parts.second}`,zone:parts.timeZoneName};
}
export function countdownText(target,now){
  if(!Number.isFinite(target)||!Number.isFinite(now))return '—';
  const seconds=Math.max(0,Math.ceil((target-now)/1000));
  return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(value=>String(value).padStart(2,'0')).join(':');
}
export function transitionText(target,now){
  if(!Number.isFinite(target))return '';
  const next=clockParts(target,'Asia/Shanghai'),current=clockParts(now,'Asia/Shanghai');
  return `${next.date===current.date?'今日':next.date.slice(5).replace('-','/')} ${next.time.slice(0,5)}`;
}
export function safeNewsUrl(value){
  try{const url=new URL(value);return ['https:','http:'].includes(url.protocol)?url.href:null;}catch{return null;}
}

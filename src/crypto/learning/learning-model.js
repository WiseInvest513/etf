import { CRYPTO_ASSET_PAGES } from '../crypto-seo.js';

export function lessonTool(kind) {
  if(['risk-budget','notional-margin-breakdown'].includes(kind))return {href:'/tools?view=risk',label:'风险预算与数量'};
  if(['risk-reward-plan','plan-builder','historical-replay','graduation-review'].includes(kind))return {href:'/tools?view=reward',label:'风险回报计算'};
  if(['leverage-simulator','margin-mode-comparison','liquidation-boundary','direction-scenario'].includes(kind))return {href:'/tools?view=leverage',label:'杠杆情景测算'};
  if(kind==='spot-perpetual-comparison')return {href:'/tools?view=paths',label:'产品与购买路径'};
  return {href:CRYPTO_ASSET_PAGES[0].path,label:'对照 BTC / ETH 真实行情'};
}

// An illustrative linear contract with fixed notional, excluding costs/funding.
export function exampleExposure(leverage, change, basis='notional') {
  const notional=basis==='margin'?200*leverage:1000;
  return {notional,margin:notional/leverage,pnl:notional*change/100,marginReturn:change*leverage};
}

// Simplified teaching ledger: each side's fee is calculated on its own notional.
export function exampleCosts({gross=6,rate=0.01,settlements=1,short=false,slippage=2}={}) {
  const entryNotional=1000, exitNotional=entryNotional+(short?-gross:gross);
  const entryFee=entryNotional*0.0005, exitFee=exitNotional*0.0005;
  const funding=1000*rate/100*settlements*(short?-1:1);
  return {entryFee,exitFee,funding,slippage,net:gross-entryFee-exitFee-funding-slippage};
}

export function lessonProgress(lesson,answers={}) {
  const passed=lesson.quizzes.filter(quiz=>answers[quiz.id]===quiz.correctOptionId).length;
  return {passed,total:lesson.quizzes.length,complete:lesson.quizzes.length>0&&passed===lesson.quizzes.length};
}

export function completedLessons(lessons,answers={}) {
  return lessons.filter(lesson=>lessonProgress(lesson,answers[lesson.id]).complete).length;
}

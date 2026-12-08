// Adapted from Wise Crypto position-size/risk-reward/leverage tools.
// Pure, temporary scenarios; no account balances, holdings or storage.
import {readNumber} from './tool-models.js';
function direction(value){if(!['long','short'].includes(value))throw new RangeError('请选择做多或做空情景。');return value==='long'?1:-1;}
function setup(v){const sign=direction(v.direction),entry=readNumber(v.entry,.000001,1e8),stop=readNumber(v.stop,.000001,1e8);const distance=sign*(entry-stop);if(distance<=0)throw new RangeError(sign===1?'做多情景的止损价应低于入场价。':'做空情景的止损价应高于入场价。');return {sign,entry,stop,distance};}
export function riskBudget(v){const s=setup(v),budget=readNumber(v.budget,.01,1e8),quantity=budget/s.distance;return {...s,budget,quantity,notional:quantity*s.entry,stopPercent:s.distance/s.entry*100};}
export function riskReward(v){const s=setup(v),target=readNumber(v.target,.000001,1e8),reward=s.sign*(target-s.entry);if(reward<=0)throw new RangeError(s.sign===1?'做多情景的目标价应高于入场价。':'做空情景的目标价应低于入场价。');return {...s,target,reward,ratio:reward/s.distance,breakeven:s.distance/(s.distance+reward)*100};}
export function leverageScenario(v){const sign=direction(v.direction),entry=readNumber(v.entry,.000001,1e8),exit=readNumber(v.exit,.000001,1e8),notional=readNumber(v.notional,.01,1e8),leverage=readNumber(v.leverage,1,100),margin=notional/leverage,quantity=notional/entry,pnl=sign*(exit-entry)*quantity;return {margin,quantity,pnl,roe:pnl/margin*100,move:sign*(exit/entry-1)*100};}

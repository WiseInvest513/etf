import { useState } from 'react';
import FuturesPractice from './FuturesPractice.jsx';
import BtcHistoricalCase from './BtcHistoricalCase.jsx';
import BtcDecisionCase from './BtcDecisionCase.jsx';

export default function FuturesLessonExperience({lesson,history,decision,dispatchDecision,onNavigate}) {
  const [mode,setMode]=useState(lesson.order>=12?'history':'principle');
  return <>
    <div className="wt-tabs fl-experience-tabs" role="group" aria-label="学习方式">
      <button type="button" aria-pressed={mode==='history'} onClick={()=>setMode('history')}>BTC 真实案例</button>
      <button type="button" aria-pressed={mode==='principle'} onClick={()=>setMode('principle')}>原理练习</button>
    </div>
    <div hidden={mode!=='history'}>{lesson.order>=22?<BtcDecisionCase history={history} order={lesson.order} state={decision} dispatch={dispatchDecision} onNavigate={onNavigate}/>:<BtcHistoricalCase history={history} order={lesson.order}/>}</div>
    <div hidden={mode!=='principle'}>{lesson.question&&<div className="fl-lesson-question"><b>{lesson.question}</b><p>{lesson.whyItMatters}</p></div>}<FuturesPractice lesson={lesson}/></div>
  </>;
}

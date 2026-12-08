import {CandleLab,VolumeLab,TimeframeLab,EmaLab,BollingerLab,ZoneLab,FibonacciLab,ContextLab} from './ChartLearningLabs.jsx';
import {RegimeLab,EvidenceLab,TriggerLab,ReplayLab,GraduationLab} from './PlanLearningLabs.jsx';
import './advanced-learning.css';

export default function AdvancedPractice({kind}) {
  switch(kind){
    case 'candle-anatomy':return <CandleLab/>;
    case 'closed-candle-timeline':return <CandleLab timeline/>;
    case 'volume-comparison':return <VolumeLab/>;
    case 'multi-timeframe-map':return <TimeframeLab/>;
    case 'ema-layer-toggle':return <EmaLab/>;
    case 'ema-ordering-sort':return <EmaLab ordering/>;
    case 'bollinger-band-context':return <BollingerLab/>;
    case 'key-zone-selector':return <ZoneLab/>;
    case 'fibonacci-anchor':return <FibonacciLab/>;
    case 'market-context-layers':return <ContextLab/>;
    case 'regime-classifier':return <RegimeLab/>;
    case 'evidence-board':return <EvidenceLab/>;
    case 'plan-builder':return <TriggerLab/>;
    case 'historical-replay':return <ReplayLab/>;
    case 'graduation-review':return <GraduationLab/>;
    default:return <p className="fl-caption">请从课程目录选择练习。</p>;
  }
}

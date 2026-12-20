import { mainSiteOrigin } from '../navigation/main-site.js';
import { useEffect, useReducer, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useAuth } from '../auth/AuthProvider.jsx';
import WiseLoginGate from '../auth/WiseLoginGate.jsx';
import CourseIcon from '../learn/CourseIcon.jsx';
import { Arrow } from '../platform/PlatformUI.jsx';
import FuturesLessonExperience from './learning/FuturesLessonExperience.jsx';
import { DirectorySidebar, DirectoryWorkspace } from '../platform/DirectoryWorkspace.jsx';
import LearningDirectionMenu from '../learn/LearningDirectionMenu.jsx';
import { lessonTool, lessonProgress, completedLessons } from './learning/learning-model.js';
import useImmersiveLearning from './learning/useImmersiveLearning.js';
import { decisionReducer, initialDecision } from './learning/btc-decision-model.js';
import { CRYPTO_ASSET_PAGES } from './crypto-seo.js';
import '../learn/learning-course.css';
import '../learn/learning-directory-nav.css';
import './learning/futures-learning.css';

// Short chapter labels keep the shared 184px directory easy to scan.
const LESSON_LABELS=['现货与永续','多空与盈亏','名义价值与保证金','市价、限价与条件单','三种价格','杠杆放大什么','逐仓与全仓','强平与维持保证金','资金费率与费用','风险预算','止盈、止损与回报','读懂一根 K 线','周期与闭合 K 线','成交量与价格','结构与多周期','EMA 价格权重','EMA 排列与交叉','布林带与波动','支撑与压力','斐波那契回撤','成交量、OI 与清算','趋势、震荡与突破','证据共振与冲突','触发、确认与失效','计划与逐根回放','风险边界检查'];

function Link({href,children}) {
  const external=/^https?:/.test(href);
  return <a className="fl-link" href={href} target={external?'_blank':undefined} rel={external?'noopener noreferrer':undefined}>{children}<Arrow external={external}/></a>;
}

export default function FuturesLearning() {
  return <WiseLoginGate title="登录后开始合约学习"><CourseLoader/></WiseLoginGate>;
}

function CourseLoader() {
  const {isLocalPreview}=useAuth();
  const [resource,setResource]=useState(null),[error,setError]=useState(''),[attempt,setAttempt]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    async function load() {
      try {
        let course;
        // Vite removes this development-only branch and its import in production.
        // Use the existing explicit local-preview account; the API has no bypass.
        if(import.meta.env.DEV && isLocalPreview) {
          const [lessons,history]=await Promise.all([import('../../catalog/futures-learning.v1.json'),import('../../catalog/futures-btc-history.v1.json')]);
          course={...lessons.default,history:history.default};
        } else {
          const response=await fetch('/api/crypto/learning/futures',{credentials:'same-origin',cache:'no-store',signal:controller.signal});
          if(!response.ok)throw new Error(response.status===401?'登录状态已过期，请重新登录后进入。':'暂时无法读取练习，请重试。');
          course=await response.json();
        }
        if(!controller.signal.aborted){setResource(course);setError('');}
      } catch(exception) {if(!controller.signal.aborted)setError(exception.message);}
    }
    load();return()=>controller.abort();
  },[isLocalPreview,attempt]);
  if(error)return <div className="wt-data-notice" role="status">{error}<button className="wt-text-button" onClick={()=>setAttempt(v=>v+1)}>重新读取</button></div>;
  if(!resource)return <p className="cr-caption" role="status">正在读取学习目录与练习…</p>;
  return <LearningWorkspace course={resource}/>;
}

function LearningWorkspace({course}) {
  const lessons=course.chapters.flatMap(chapter=>chapter.lessons);
  const [lessonId,setLessonId]=useState(lessons[0].id),[quick,setQuick]=useState(false),[revision,setRevision]=useState(0),[answers,setAnswers]=useState({});
  const [expanded,setExpanded]=useState(true),[openChapter,setOpenChapter]=useState(course.chapters[0].id);
  const [decision,dispatchDecision]=useReducer(decisionReducer,undefined,initialDecision);
  const rootRef=useRef(null),lessonRef=useRef(null),directoryRef=useRef(null);
  const {immersive,enter,close}=useImmersiveLearning(rootRef);
  const lesson=lessons.find(item=>item.id===lessonId)||lessons[0];
  const chapter=course.chapters.find(item=>item.lessons.includes(lesson));
  const quickPath=lessons.filter(item=>item.isQuickPath),path=quick?quickPath:lessons;
  const position=path.findIndex(item=>item.id===lesson.id),next=path[position+1];
  const chapterLessons=chapter.lessons.filter(item=>!quick||item.isQuickPath);
  const nextChapter=next&&course.chapters.find(item=>item.lessons.includes(next));
  const chapterEnd=!next||chapter.id!==nextChapter.id;
  const progress=lessonProgress(lesson,answers[lesson.id]),done=completedLessons(path,answers);
  const selectLesson=id=>{
    if(id===lessonId)return;
    flushSync(()=>{setLessonId(id);setOpenChapter(course.chapters.find(item=>item.lessons.some(row=>row.id===id)).id);});
    requestAnimationFrame(()=>{
      const node=lessonRef.current,root=rootRef.current;
      node?.focus({preventScroll:true});
      if(!node||!root)return;
      const compact=window.matchMedia('(max-width:1050px)').matches;
      const directoryHeight=compact?directoryRef.current.getBoundingClientRect().height:0;
      const top=node.getBoundingClientRect().top;
      if(immersive){
        const offset=root.querySelector('.fl-heading').getBoundingClientRect().height+directoryHeight+24;
        if(top<offset||compact)root.scrollTo({top:Math.max(0,root.scrollTop+top-root.getBoundingClientRect().top-offset),behavior:'instant'});
      }else{
        const offset=parseFloat(getComputedStyle(root).getPropertyValue('--wt-header-height'))+directoryHeight+16;
        if(top<offset||compact)window.scrollTo({top:Math.max(0,window.scrollY+top-offset),behavior:'instant'});
      }
    });
  };
  const setAnswer=(quizId,answer)=>setAnswers(previous=>({...previous,[lesson.id]:{...previous[lesson.id],[quizId]:answer}}));
  useEffect(()=>{
    const reset=()=>{setLessonId(course.chapters[0].lessons[0].id);setOpenChapter(course.chapters[0].id);setExpanded(true);setQuick(false);setAnswers({});dispatchDecision({type:'reset'});setRevision(v=>v+1);};
    const leave=()=>flushSync(reset),restore=event=>{if(event.persisted)reset();};
    window.addEventListener('pagehide',leave);window.addEventListener('pageshow',restore);
    return()=>{window.removeEventListener('pagehide',leave);window.removeEventListener('pageshow',restore);};
  },[course]);
  return <section ref={rootRef} className={`fl-page${immersive?' is-immersive':''}`} role={immersive?'dialog':undefined} aria-modal={immersive?true:undefined} aria-label={immersive?'合约学习沉浸模式':'合约学习'}>
    <DirectoryWorkspace className="fl-layout">
      <DirectorySidebar ref={directoryRef} className={`sl-topic-directory fl-directory${expanded?' is-expanded':''}`} aria-label="合约学习目录">
        <b className="sl-directory-title">学习中心</b>
        <LearningDirectionMenu path="/learn/futures" expanded={expanded} listId="futures-chapter-directory" onToggle={()=>{if(window.matchMedia('(max-width:1050px)').matches)directoryRef.current.querySelector('select')?.focus();else setExpanded(value=>!value);}}>
        <div className="fl-desktop-directory" id="futures-chapter-directory" hidden={!expanded}>{course.chapters.map((item,index)=>{
          const visible=item.lessons.filter(row=>!quick||row.isQuickPath);
          if(!visible.length)return null;
          return <details key={item.id} open={openChapter===item.id}>
            <summary onClick={event=>{event.preventDefault();setOpenChapter(value=>value===item.id?null:item.id);}}><span className="fl-chapter-number" aria-hidden="true">{String(index+1).padStart(2,'0')}</span><span>{item.title}</span><small>{completedLessons(visible,answers)}/{visible.length}</small></summary>
            <div>{visible.map(row=>{const complete=lessonProgress(row,answers[row.id]).complete;return <button key={row.id} type="button" aria-label={`${String(row.order).padStart(2,'0')} ${row.title}`} title={row.title} aria-current={row.id===lesson.id?'step':undefined} onClick={()=>selectLesson(row.id)}>
              <span>{String(row.order).padStart(2,'0')}</span><b>{LESSON_LABELS[row.order-1]||row.title}</b>{complete&&<span className="fl-done" aria-label="已完成"><CourseIcon name="check"/></span>}
            </button>;})}</div>
          </details>;
        })}</div>
        </LearningDirectionMenu>
        <label className="fl-mobile-directory"><span>章节</span>
          <select className="wt-input" aria-label="选择章节与练习" value={lessonId} onChange={event=>selectLesson(event.target.value)}>
            {course.chapters.map(item=>{const visible=item.lessons.filter(row=>!quick||row.isQuickPath);return visible.length?<optgroup key={item.id} label={item.title}>{visible.map(row=><option key={row.id} value={row.id}>{String(row.order).padStart(2,'0')} · {row.title}{lessonProgress(row,answers[row.id]).complete?' ✓':''}</option>)}</optgroup>:null;})}
          </select>
        </label>
      </DirectorySidebar>
      <div className="sl-workspace-content">
      <div className="learn-course fl-course">
      <header className="wt-page-heading fl-heading">
      <div><h1>合约学习</h1><p>{immersive?'专注当前一节 · Esc 可退出':'弄懂一个问题，动手验证，再带着答案进入下一节。'}</p></div>
      <div className="fl-heading-actions">
        {!immersive&&<nav className="fl-heading-links" aria-label="案例、分析与工具"><button className="wt-text-button fl-link" onClick={()=>selectLesson(lessons[16].id)}>看 BTC 历史案例<Arrow/></button><Link href={CRYPTO_ASSET_PAGES[0].path}>BTC / ETH 分析</Link><Link href="/tools?view=risk">风险工具</Link></nav>}
        <button className={`wt-button ${immersive?'':'wt-primary'}`} data-exit-immersive={immersive?'true':undefined} onClick={immersive?close:enter}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d={immersive?'M3 9h6V3m12 6h-6V3M3 15h6v6m12-6h-6v6':'M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6'}/></svg>{immersive?'退出沉浸':'全屏沉浸学习'}</button>
      </div>
    </header>
        <div className="fl-course-controls">
          <div className="wt-tabs fl-route-tabs" role="group" aria-label="学习路线">
            <button type="button" aria-pressed={!quick} onClick={()=>setQuick(false)}>完整目录</button>
            <button type="button" aria-pressed={quick} onClick={()=>{setQuick(true);if(!lesson.isQuickPath)selectLesson(quickPath[0].id);}}>快速入门 · {quickPath.length} 节</button>
          </div>
          <div className="fl-course-progress"><span>本次完成 <b>{done} / {path.length}</b></span><progress className="fl-progress" value={done} max={path.length} aria-label="本次学习进度"/><small>每节 3 项检查 · 刷新后清空</small></div>
        </div>
      <article className="fl-lesson" ref={lessonRef} tabIndex="-1" aria-label="当前练习">
        <header className="fl-lesson-heading">
          <div className="fl-lesson-context"><span className="fl-eyebrow"><CourseIcon name={course.chapters.indexOf(chapter)===1?'funding':'stock'}/>{chapter.title} · 第 {lesson.order} 节</span><span className="fl-lesson-count">第 {position+1} / {path.length} 节</span></div>
          <h2>{lesson.title}</h2><p>{lesson.summary}</p>
        </header>
        {lesson===chapterLessons[0]&&(lesson.order>=12?<details className="fl-chapter-outline"><summary>本章目标 · {chapter.title}</summary><div className="fl-outcomes">{chapter.outcomes?.map(outcome=><span key={outcome}><CourseIcon name="check"/>{outcome}</span>)}</div></details>:<div className="fl-chapter-brief"><CourseIcon name="review"/><div><strong>这一章，你会带走什么？</strong><div className="fl-outcomes">{chapter.outcomes?.map(outcome=><span key={outcome}><CourseIcon name="check"/>{outcome}</span>)}</div></div></div>)}
        <div className="fl-lesson-body" key={`${lesson.id}:${revision}`}>
          <FuturesLessonExperience lesson={lesson} history={course.history} decision={decision} dispatchDecision={dispatchDecision} onNavigate={order=>selectLesson(lessons.find(item=>item.order===order).id)}/>
          <div className="fl-takeaway"><b><CourseIcon name="check"/>记住这一点</b><p>{lesson.takeaway}</p></div>
          <LessonQuiz lesson={lesson} answers={answers[lesson.id]||{}} onAnswer={setAnswer}/>
        </div>
        <section className={`fl-next-step${chapterEnd?' is-chapter-end':''}`} aria-label={chapterEnd?'章节衔接':'继续学习'}>
          <span className="fl-next-icon"><CourseIcon name={chapterEnd?'review':'order'}/></span>
          <div>{chapterEnd?<><span className="fl-next-label">{chapter.title} · 已完成 {completedLessons(chapterLessons,answers)} / {chapterLessons.length} 节</span><h3>{next?nextChapter.challenge:'把学过的内容串成自己的检查顺序'}</h3><p>{next?`下一章 · ${nextChapter.title}：${nextChapter.summary}`:`本次已完成 ${done} / ${path.length} 节理解检查，可回到目录补齐，或使用风险工具继续验证。`}</p></>:<><span className="fl-next-label">{progress.complete?'本节 3 项已核对，继续下一步':'本节检查 '+progress.passed+' / '+progress.total+' · 也可先继续浏览'}</span><h3>下一节 · {next.title}</h3><p>{next.question||next.summary}</p></>}</div>
          {next?<button className="wt-button wt-primary" onClick={()=>selectLesson(next.id)}>{chapterEnd?'进入下一章':'继续下一节'}<Arrow/></button>:<button className="wt-button wt-primary" onClick={()=>selectLesson((path.find(row=>!lessonProgress(row,answers[row.id]).complete)||path[0]).id)}>{done===path.length?'从头回顾':'回看待完成'}</button>}
        </section>
        <footer className="fl-lesson-footer"><div className="fl-related"><span>配套工具</span><Link href={lessonTool(lesson.interaction.kind).href}>{lessonTool(lesson.interaction.kind).label}</Link></div><button className="wt-button" disabled={position<=0} onClick={()=>selectLesson(path[position-1].id)}>上一节</button></footer>
        {lesson.source&&<div className="fl-source"><span>{lesson.source.note||'规则参考 · 具体以平台适用条款为准'}</span><Link href={lesson.source.url}>{lesson.source.label}</Link></div>}
      </article>
      </div>
    <div className="fl-footnote"><span>进度与答案仅保留在本次页面内。BTC 案例为真实历史行情；原理练习中的交易参数为教学假设。</span><Link href={mainSiteOrigin()+'/articles/series/crypto-basics'}>到主站阅读完整教程</Link></div>
      </div>
    </DirectoryWorkspace>
  </section>;
}

function LessonQuiz({lesson,answers,onAnswer}) {
  const [index,setIndex]=useState(0),questionRef=useRef(null);
  const quiz=lesson.quizzes[index],answer=answers[quiz.id],correct=answer===quiz.correctOptionId;
  const progress=lessonProgress(lesson,answers);
  const changeQuestion=i=>{setIndex(i);requestAnimationFrame(()=>questionRef.current?.focus({preventScroll:true}));};
  return <section className="fl-quiz wt-tone-purple" aria-label="理解检查">
    <header><h3><CourseIcon name="practice"/>理解检查 <small>{progress.passed} / {progress.total}</small></h3><div className="wt-tabs" role="group" aria-label="练习类型">{['概念','情境','边界'].map((label,i)=><button key={label} aria-pressed={index===i} onClick={()=>changeQuestion(i)}>{answers[lesson.quizzes[i].id]===lesson.quizzes[i].correctOptionId&&<CourseIcon name="check"/>}{label}</button>)}</div></header>
    <p className="fl-question" ref={questionRef} tabIndex="-1">{quiz.question}</p><div className="fl-answers" role="group" aria-label={quiz.question}>{quiz.options.map(option=><button key={option.id} aria-pressed={answer===option.id} onClick={()=>onAnswer(quiz.id,option.id)}><span>{option.id==='unsure'?'?':option.id.toUpperCase()}</span>{option.label}</button>)}</div>
    {answer&&<div className={`fl-feedback ${correct?'is-correct':''}`} role="status"><b>{correct?'理解正确':answer==='unsure'?'先看思路，再试一次':'再核对一下'}</b><p>{correct?quiz.correctExplanation:quiz.incorrectExplanation}</p><div className="fl-feedback-actions"><button className="wt-text-button" onClick={()=>onAnswer(quiz.id,null)}>重新选择</button>{correct&&index<lesson.quizzes.length-1&&<button className="wt-text-button" onClick={()=>changeQuestion(index+1)}>接着做{index===0?'情境':'边界'}题<Arrow/></button>}</div></div>}
    {progress.complete&&<p className="fl-checks-done" role="status"><CourseIcon name="check"/>本节三项检查已完成。试着用自己的话解释一次，再继续下一节。</p>}
  </section>;
}

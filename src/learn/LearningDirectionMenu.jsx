import { LEARNING_DIRECTIONS } from './learning-route-meta.js';

export function DirectoryChevron() {
  return <svg className="sl-directory-chevron" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m6 8 4 4 4-4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg>;
}

// Shared category navigation for continuous reading and the contract workbook.
export default function LearningDirectionMenu({path,expanded,onToggle,onDisclosure,children,listId}) {
  return <nav aria-label="学习方向">{LEARNING_DIRECTIONS.map(topic=>{
    const active=topic.path===path;
    return <div key={topic.path} className={`sl-topic-group${active?' is-current':''}`}>
      <a className="sl-topic-link" href={topic.path} aria-current={active?'page':undefined} onClick={event=>{
        if(active&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey){event.preventDefault();onToggle();}
      }}><span aria-hidden="true" className={`tl-illustration tl-art-${topic.heroArt} sl-topic-art`}/><span>{topic.directoryLabel}</span></a>
      {active&&<button type="button" className="sl-directory-disclosure" aria-label={`${expanded?'收起':'展开'}${topic.directoryLabel}章节目录`} aria-expanded={expanded} aria-controls={listId} onClick={onDisclosure||onToggle}><DirectoryChevron/></button>}
      {active&&children}
    </div>;
  })}</nav>;
}

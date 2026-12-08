import { Fragment, useLayoutEffect, useState } from "react";
import { Arrow } from "../platform/PlatformUI.jsx";
import CourseIcon from "./CourseIcon.jsx";
import CoursePurchaseGuide from "./CoursePurchaseGuide.jsx";
import OptionsPayoffPractice from "./OptionsPayoffPractice.jsx";
import OptionsGreeksPractice from "./OptionsGreeksPractice.jsx";
import OptionsCourseExam from "./OptionsCourseExam.jsx";
import "./learning-course.css";

function CoursePractice({ practice, checklist }) {
  const [choice, setChoice] = useState(null);
  const [result, setResult] = useState(null);

  function checkAnswer(event) {
    event.preventDefault();
    if (choice !== null) setResult(choice === practice.correctIndex);
  }

  return <aside className="sl-practice">
    <h3><CourseIcon name="practice" />{practice.heading}</h3>
    <form onSubmit={checkAnswer}>
      <fieldset>
        <legend>{practice.question}</legend>
        {practice.fields.map(({ value }, index) => <label key={value} className="sl-option">
          <input type="radio" name="course-answer" value={value} checked={choice === index} onChange={() => { setChoice(index); setResult(null); }} />
          <span>{value}</span>
        </label>)}
      </fieldset>
      <button className="learn-button sl-answer" type="submit" disabled={choice === null}>核对答案</button>
      <div className="sl-feedback" role="status">
        {result !== null && <div className="sl-feedback-copy">
          <strong>{result ? "答对了" : "再核对一下"}</strong>
          <p>{practice.feedback}</p>
        </div>}
      </div>
    </form>
    {practice.sourceHref && <a className="sl-source" href={practice.sourceHref}>{practice.sourceLabel} <Arrow external={practice.sourceHref.startsWith("https://")} /></a>}
    <details className="sl-mini-check">
      <summary>{practice.checklistLabel || "第一课核对清单"}</summary>
      <ul>{checklist.map(item => <li key={item}>{item}</li>)}</ul>
    </details>
  </aside>;
}

function ChapterChecklist({ stage }) {
  return <aside className="sl-practice">
    <h3><CourseIcon name={stage.icon} />这一课怎么练</h3>
    <ul className="sl-checklist">
      {stage.checklist.map(item => <li key={item}><CourseIcon name="check" /><span>{item}</span></li>)}
    </ul>
  </aside>;
}

function LessonComparison({ table, stageId }) {
  const noteId = `${stageId}-table-note`;
  return <div className="sl-comparison">
    <div className="sl-comparison-scroll" tabIndex={0} role="region" aria-label={table.caption}>
      <table aria-describedby={table.note ? noteId : undefined}>
        <caption>{table.caption}</caption>
        <thead><tr>{table.headings.map(heading => <th key={heading} scope="col">{heading}</th>)}</tr></thead>
        <tbody>{table.rows.map(([label, ...values]) => <tr key={label}>
          <th scope="row">{label}</th>
          {values.map((value, column) => <td key={table.headings[column + 1]}>{value}</td>)}
        </tr>)}</tbody>
      </table>
    </div>
    {table.note && <p id={noteId}>{table.note}</p>}
  </div>;
}

function ApproachPath({ path, icon }) {
  return <div className={`sl-approach-path sl-approach-${icon}`}>
    <h3><CourseIcon name={icon} />{path.title}</h3>
    <ol>{path.steps.map((step, index) => <li key={step}>
      {index > 0 && <Arrow />}
      <span>{step}</span>
    </li>)}</ol>
    <p>{path.summary}</p>
  </div>;
}

function PracticalStudy({ followUp, seriesHref }) {
  return <section className="sl-follow-up" id={followUp.id} tabIndex={-1} aria-labelledby="course-follow-up-title">
    <div className={`sl-follow-up-intro${followUp.coverSrc ? " has-cover" : ""}`}>
      <div>
        <h2 id="course-follow-up-title">{followUp.heading}</h2>
        <p>{followUp.description}</p>
        <a className="learn-button sl-primary sl-series-cta" href={seriesHref}>{followUp.action} <Arrow external /></a>
      </div>
      {followUp.coverSrc && <img src={followUp.coverSrc} width="960" height="540" loading="lazy" decoding="async" alt="" />}
    </div>
    <ol className="sl-follow-up-tutorials">
      {followUp.tutorials.map(({ icon, topic, href, context }) => <li key={href}>
        <a className="sl-follow-up-card" href={href}>
          <span className="sl-follow-up-icon"><CourseIcon name={icon} /></span>
          <span className="sl-follow-up-card-copy"><strong>{topic}</strong><span>{context}</span></span>
          <Arrow external />
        </a>
      </li>)}
    </ol>
  </section>;
}

function CourseLesson({ stage, index, intro, practice }) {
  const headingId = `${stage.id}-heading`;
  let activity = null;
  if (!stage.purchase) {
    if (stage.interaction === "options-payoff") activity = <OptionsPayoffPractice checklist={stage.checklist} />;
    else if (stage.interaction === "options-greeks") activity = <OptionsGreeksPractice checklist={stage.checklist} />;
    else if (practice) activity = <CoursePractice practice={practice} checklist={stage.checklist} />;
    else activity = <ChapterChecklist stage={stage} />;
  }
  return <section className="sl-chapter" id={stage.id} tabIndex={-1} aria-labelledby={headingId}>
    <div className={stage.purchase ? 'sl-purchase-heading' : 'sl-chapter-grid'}>
      <div className="sl-chapter-main">
        <h2 id={headingId}><span className="sl-chapter-icon"><CourseIcon name={stage.icon} /></span><span className="sl-chapter-number" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>{stage.title}</h2>
        <p className="sl-stage-lead">{stage.description}</p>
        <p>{stage.explanation}</p>
        {stage.table && <LessonComparison table={stage.table} stageId={stage.id} />}
        {index === 0 && <div className="sl-terms">
          <h3>{intro.heading}</h3>
          <p>{intro.description}</p>
          <dl>{intro.terms.map(({ icon, label, detail }) => <div key={label}>
            <dt><CourseIcon name={icon} />{label}</dt>
            <dd>{detail}</dd>
          </div>)}</dl>
        </div>}
      </div>
      {activity}
    </div>
    {stage.purchase && <CoursePurchaseGuide purchase={stage.purchase} checklist={stage.checklist} />}
    <footer className="sl-chapter-actions">
      <ul aria-label="本课延伸阅读">
        {stage.links.map(({ href, label, context }) => <li key={href}>
          <a href={href} title={context}>{label} <Arrow external={href.startsWith("https://")} /></a>
        </li>)}
      </ul>
    </footer>
  </section>;
}

export default function LearningCourse({ page, catalogLink, children }) {
  const { theme, heroSrc, heroArt, intro, approach, practice, followUp, exam, advanced, publication, quickLinks = [] } = page.course;
  const purchaseLesson = page.stages.find(stage => stage.purchase);
  const examAfter = page.stages.findIndex(stage => stage.id === exam?.afterStageId);

  useLayoutEffect(() => {
    // Resolve incoming deep links once after the lazy page has mounted.
    // All lessons stay in the document; subsequent anchors use native scrolling.
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView({ behavior: "instant", block: "start" });
  }, []);

  return <div className={`etf-learning is-learning-index learn-course learn-course-${theme}`}>
    <div className="learn-container">
      <header className="sl-hero">
        <div className="sl-hero-copy">
          <h1>{page.heading}</h1>
          <p>{page.description}</p>
          {publication && <p>发布：{publication.publisher}{page.updatedAt && <> · 更新：<time dateTime={page.updatedAt}>{page.updatedAt}</time></>}</p>}
          {(catalogLink || purchaseLesson || quickLinks.length > 0 || theme === "crypto") && <div className="sl-hero-actions">
            {catalogLink && <a className="sl-source" href={catalogLink.href}>{catalogLink.label} <Arrow /></a>}
            {purchaseLesson && <a className="sl-source sl-purchase-jump" href={`#${purchaseLesson.id}`}><CourseIcon name="order" />购买路径与操作 <Arrow /></a>}
            {quickLinks.map(({ href, label }) => <a key={href} className="sl-source" href={href}>{label} <Arrow /></a>)}
            {theme === "crypto" && <a className="sl-source" href="/learn/futures">合约学习与互动练习 <Arrow /></a>}
          </div>}
        </div>
        <div className="sl-hero-image">
          {heroSrc
            ? <img src={heroSrc} width="1200" height="800" alt="" fetchPriority="high" />
            : <span aria-hidden="true" className={`tl-illustration tl-art-${heroArt} sl-hero-illustration`} />}
        </div>
      </header>

      {page.stages.map((stage, index) => <Fragment key={stage.id}>
        {stage.id === advanced?.fromStageId && <h2 className="sl-course-advanced-title">{advanced.heading}</h2>}
        <CourseLesson stage={stage} index={index} intro={intro} practice={stage.practice ?? (index === 0 ? practice : null)} />
        {index === examAfter && <OptionsCourseExam exam={exam} />}
      </Fragment>)}

      <section className="sl-approach" aria-labelledby="course-approach-title">
        <h2 id="course-approach-title">{approach.heading}</h2>
        <p>{approach.intro}</p>
        <div className="sl-approach-grid">
          <ApproachPath path={approach.earlier} icon="market" />
          <span className="sl-approach-arrow" aria-hidden="true"><Arrow /></span>
          <ApproachPath path={approach.current} icon="check" />
        </div>
      </section>
      {exam && examAfter === -1 && <OptionsCourseExam exam={exam} />}
      <PracticalStudy followUp={followUp} seriesHref={page.seriesHref} />
      {children}
    </div>
  </div>;
}

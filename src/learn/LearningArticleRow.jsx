import { Arrow } from "../platform/PlatformUI.jsx";

export default function LearningArticleRow({ id, number, title, summary, category, cover, href }) {
  const external = href?.startsWith("https://");
  const className = `learn-article-row${cover ? "" : " is-text-row"}${href ? "" : " is-planned"}`;
  const content = <>
    {number != null && <span className="learn-row-number" aria-hidden="true">{String(number).padStart(2, "0")}</span>}
    {cover && <div className="learn-row-cover"><img {...cover} alt="" decoding="async" /></div>}
    <div className="learn-row-copy">
      <h3>{title}</h3>
      <p className="learn-row-excerpt">{summary}</p>
      {category && <div className="learn-row-meta">
        <span className="learn-row-category">{category}</span><span>在主站阅读全文 ↗</span>
      </div>}
    </div>
    {href ? <span className="learn-row-action" aria-hidden="true"><Arrow external={external && !category} /></span> : <span className="learn-row-spacer" />}
  </>;
  return <li id={id} className="learn-row-anchor">
    {href ? <a href={href} className={className} data-category={category}>{content}</a>
      : <div className={className} data-category={category}>{content}</div>}
  </li>;
}

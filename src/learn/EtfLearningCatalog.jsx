import { useState } from "react";
import { Arrow } from "../platform/PlatformUI.jsx";
import LearningArticleRow from "./LearningArticleRow.jsx";
import { ETF_CATALOG_ID, LEARNING_CATEGORIES, articlePath, filterArticles, learningHref } from "./learning-content.js";

export default function EtfLearningCatalog() {
  const [category, setCategory] = useState("全部");
  const [query, setQuery] = useState("");
  const articles = filterArticles(category, query);
  const isFiltered = category !== "全部" || Boolean(query);

  return <section className="learn-catalog" id={ETF_CATALOG_ID} aria-labelledby="etf-topics-title">
    <h2 id="etf-topics-title">ETF 主题目录</h2>
    <div className="learn-catalog-toolbar">
      <div className="learn-filters">
        <div className="learn-category-filters" role="group" aria-label="按文章分类筛选">
          {["全部", ...LEARNING_CATEGORIES].map(item => <button key={item} type="button" aria-pressed={category === item} onClick={() => setCategory(item)}>{item}</button>)}
        </div>
        <label className="learn-search">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" stroke="currentColor" strokeWidth="1.6"/><path d="m15.5 15.5 5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>
          <span className="learn-sr-only">搜索学习主题</span>
          <input type="search" placeholder="搜索主题" value={query} onChange={event => setQuery(event.target.value)} />
        </label>
      </div>
    </div>
    <div className="learn-results" role="status">{isFiltered ? `找到 ${articles.length} 个主题` : ""}</div>
    <ol className="learn-article-list">
      {articles.map(article => <LearningArticleRow key={article.slug} id={article.slug} number={article.number} title={article.title} summary={article.summary || article.subtitle} category={article.category} cover={article.cover} href={learningHref(articlePath(article))} />)}
    </ol>
    {articles.length === 0 && <div className="learn-empty">
      <h3>暂时没有匹配的主题</h3>
      <p>换一个关键词，或返回完整学习目录。</p>
      <button type="button" className="learn-text-link" onClick={() => { setQuery(""); setCategory("全部"); }}>清除筛选 <Arrow /></button>
    </div>}
  </section>;
}

import WiseWordmark from "../platform/WiseWordmark.jsx";
import { useEffect } from "react";
import { BASKET_IMAGE, ETF_CATALOG_ID, MAIN_LEARNING_URL, LEARNING_PATH, articlePath, learningHref } from "./learning-content.js";
import { LEARNING_PAGES, learningStructuredData } from "./learning-seo.js";
import { SITE_ORIGIN } from "../seo/seo-content.js";
import "./etf-learning.css";
import "./learning-directory.css";

function Arrow({ direction = "right" }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true" style={direction === "left" ? { transform: "rotate(180deg)" } : undefined}><path d="M4 12h15m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg>;
}

function LearningHeader() {
  const links = [{ href: "/", text: "首页" }, { href: LEARNING_PATH, text: "ETF 学习" }, { href: "/tools?view=query&kind=funds", text: "今日额度" }, { href: "/etf?sort=premium&direction=desc", text: "今日溢价" }];
  const items = links.map((link) => <a key={link.href} href={link.href} aria-current={link.href === LEARNING_PATH ? "page" : undefined}>{link.text}</a>);
  return <header className="learn-header"><div className="learn-header-inner">
    <a className="learn-logo" href="/" aria-label="WiseTicks 首页"><img src="/wiseticks/brand/wiseticks-icon.svg?v=orbit-c1" width="36" height="36" alt=""/><WiseWordmark/></a>
    <nav className="learn-desktop-nav" aria-label="学习栏目导航">{items}</nav>
    <details className="learn-mobile-menu"><summary>菜单 <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true"><path d="m5 8 5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.5"/></svg></summary><nav aria-label="移动端学习导航">{items}</nav></details>
  </div></header>;
}

function LearningFooter() {
  return <footer className="learn-footer"><div><a href={LEARNING_PATH}>WiseTicks · 学习</a><span>先理解，再做选择。</span></div><p>内容仅作知识介绍，不构成投资建议。投资有风险，历史表现不代表未来收益。</p></footer>;
}

function ArticleDestination({ article }) {
  return <main id="learn-main" className="learn-container learn-not-found">
    <span className="learn-eyebrow">ETF 学习 · {article.category}</span>
    <h1>{article.title}</h1><p>{article.summary || article.subtitle}</p>
    <p>这篇内容已整合到 Wise Invest 主站。后续更新、完整正文与下一篇，都在主站继续阅读。</p>
    <a href={learningHref(articlePath(article))} className="learn-button">前往主站阅读全文 <Arrow/></a>
    <p><a href={learningHref(MAIN_LEARNING_URL)}>查看完整学习路线</a> · <a href={`${LEARNING_PATH}#${ETF_CATALOG_ID}`}>返回 ETF 主题目录</a></p>
  </main>;
}

export default function EtfLearningPage({ path }) {
  const normalized = path.replace(/\/$/, "");
  const page = LEARNING_PAGES.find((item) => item.path === normalized);
  useEffect(() => {
    document.title = page?.title || "文章未找到 - WiseTicks";
    const upsert = (selector, tag, attributes) => {
      let element = document.head.querySelector(selector);
      if (!element) { element = document.createElement(tag); document.head.appendChild(element); }
      Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, value));
    };
    upsert('meta[name="description"]', "meta", { name: "description", content: page?.description || "返回ETF学习目录，阅读已发布的入门文章。" });
    upsert('meta[name="robots"]', "meta", { name: "robots", content: page ? "index,follow" : "noindex,follow" });
    upsert('link[rel="canonical"]', "link", { rel: "canonical", href: page?.canonical || `${SITE_ORIGIN}${page?.path || LEARNING_PATH}` });
    for (const property of ["og:title", "og:description", "og:url", "og:type", "og:image"]) {
      const value = { "og:title": document.title, "og:description": page?.description || "", "og:url": page?.canonical || `${SITE_ORIGIN}${page?.path || LEARNING_PATH}`, "og:type": "website", "og:image": `${SITE_ORIGIN}${page?.article?.cover.src || BASKET_IMAGE.src}` }[property];
      upsert(`meta[property="${property}"]`, "meta", { property, content: value });
    }
    const script = document.head.querySelector("script[data-wise-learning]") || document.createElement("script");
    script.type = "application/ld+json";
    script.dataset.learning = "true";
    if (page) { script.textContent = JSON.stringify(learningStructuredData(page, SITE_ORIGIN)); document.head.appendChild(script); }
    return () => script.remove();
  }, [page]);
  return <div className="etf-learning"><a className="learn-skip" href="#learn-main">跳到正文</a><LearningHeader/>{page ? <ArticleDestination article={page.article}/> : <main id="learn-main" className="learn-container learn-not-found"><span className="learn-eyebrow">ETF 学习</span><h1>没有找到这篇文章</h1><p>你可以返回学习目录，前往主站继续学习。</p><a href={`${LEARNING_PATH}#${ETF_CATALOG_ID}`} className="learn-button">返回学习目录 <Arrow/></a></main>}<LearningFooter/></div>;
}

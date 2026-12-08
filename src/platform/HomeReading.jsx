import { useEffect, useRef, useState } from 'react';
import { Arrow, Panel } from './PlatformUI.jsx';
import { HOME_LEARNING_SERIES, homeLearningHref } from './home-learning-links.js';

const RECENT_ARTICLES_PATH = '/articles?view=all&sort=newest';

function MainSiteLink({ path, children, className }) {
  return <a className={className} href={homeLearningHref(path)} target="_blank" rel="noopener noreferrer">
    {children}<Arrow external/>
  </a>;
}

function isArticle(row) {
  return row && typeof row.id === 'string' && typeof row.title === 'string' && row.title.trim()
    && typeof row.href === 'string' && /^\/articles\/[^\s\\?#]+$/.test(row.href)
    && typeof row.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(row.date)
    && Number.isFinite(Date.parse(row.date));
}

function RecentArticles() {
  const root = useRef(null);
  const [articles, setArticles] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    let timer;
    let active = true;

    const load = async () => {
      timer = window.setTimeout(() => controller.abort(), 6500);
      try {
        const response = await fetch(homeLearningHref('/api/articles-fs?view=recent'), {
          credentials: 'omit', signal: controller.signal,
        });
        if (!response.ok) throw new Error('Articles unavailable');
        const result = await response.json();
        const rows = Array.isArray(result.articles) ? result.articles.filter(isArticle).slice(0, 4) : [];
        if (active) setArticles(rows);
      } catch {
        if (active) setArticles([]);
      } finally {
        window.clearTimeout(timer);
      }
    };

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      void load();
    }, { rootMargin: '260px 0px' });
    observer.observe(root.current);

    return () => {
      active = false;
      observer.disconnect();
      controller.abort();
      window.clearTimeout(timer);
    };
  }, []);

  return <div ref={root} className="wh-recent-articles">
    <Panel title="最近更新" icon="📝" className="wh-reading-panel"
      action={<MainSiteLink path={RECENT_ARTICLES_PATH}>全部文章</MainSiteLink>}>
      {articles?.length ? <ul className="wh-reading-list">
        {articles.map(article => <li key={article.id}>
          <MainSiteLink path={article.href}>
            <span>{article.title}</span><time dateTime={article.date}>{article.date.slice(5).replace('-', '/')}</time>
          </MainSiteLink>
        </li>)}
      </ul> : <div className="wh-reading-fallback">
        {articles === null && <p role="status">正在读取 Wise Invest 发布记录…</p>}
        <MainSiteLink path={RECENT_ARTICLES_PATH}>查看主站最近文章</MainSiteLink>
        {articles?.length === 0 && <>
          <h3>推荐阅读</h3>
          <ul className="wh-reading-list">
            <li><MainSiteLink path="/articles/etf/qdii-premiums"><span>读懂 QDII ETF 的溢价与净值</span></MainSiteLink></li>
            <li><MainSiteLink path="/articles/etf/dca-compounding"><span>定投与复利如何影响长期积累</span></MainSiteLink></li>
          </ul>
        </>}
      </div>}
    </Panel>
  </div>;
}

export default function HomeReading() {
  return <>
    <RecentArticles/>
    <Panel title="猜你想要学习" icon="📚" tone="purple" className="wh-reading-panel"
      action={<MainSiteLink path="/articles?view=series">全部系列</MainSiteLink>}>
      <ul className="wh-reading-list">
        {HOME_LEARNING_SERIES.map(item => <li key={item.slug}>
          <MainSiteLink path={`/articles/series/${item.slug}`} className={`wt-tone-${item.tone}`}>
            <span>{item.title}</span><small>{item.topic}</small>
          </MainSiteLink>
        </li>)}
      </ul>
    </Panel>
  </>;
}

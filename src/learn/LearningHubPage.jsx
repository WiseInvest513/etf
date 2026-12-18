import { learningHref } from './learning-content.js';
import { DirectoryWorkspace } from "../platform/DirectoryWorkspace.jsx";
import LearningDirectionMenu from "./LearningDirectionMenu.jsx";
import LearningResources from "./LearningResources.jsx";
import { LEARN_HUB_ENTRIES, LEARN_HUB_MAIN_SITE } from "./learning-hub.js";
import { PLATFORM_PAGE_META } from "../platform/platform-model.js";
import "./etf-learning.css";
import "./learning-directory.css";
import "./learning-directory-nav.css";
import "./learning-hub.css";

const hub = PLATFORM_PAGE_META.find(page => page.path === "/learn");

export default function LearningHubPage() {
  return <main className="wt-main sl-learning-workspace">
    <DirectoryWorkspace>
      <aside className="wt-directory-sidebar sl-topic-directory" aria-label="学习目录">
        <b className="sl-directory-title">学习中心</b>
        <LearningDirectionMenu path="/learn" expanded={false} listId="learn-hub-directory" />
      </aside>
      <div className="sl-workspace-content">
        <div className="learn-hub">
          <header className="learn-hub-hero">
            <h1>{hub.heading}</h1>
            <p>{hub.description}</p>
          </header>
          <section aria-labelledby="learn-hub-directions">
            <h2 id="learn-hub-directions">选择学习方向</h2>
            <div className="learn-hub-grid">
              {LEARN_HUB_ENTRIES.map(entry => <article key={entry.path} className="learn-hub-card">
                <small>{entry.directoryLabel}{entry.note ? ` · ${entry.note}` : ""}</small>
                <h3><a href={entry.path}>{entry.heading}</a></h3>
                <p>{entry.description}</p>
                <a className="learn-hub-action" href={entry.path}>{entry.action} →</a>
              </article>)}
            </div>
          </section>
          <section aria-labelledby="learn-hub-main-site">
            <h2 id="learn-hub-main-site">主站系统教程</h2>
            <p>完整文章和进阶教程在 Wise Invest 主站继续阅读。</p>
            <ul className="learn-hub-links">
              {LEARN_HUB_MAIN_SITE.map(link => <li key={link.href}><a href={learningHref(link.href)} target="_blank" rel="noopener noreferrer">{link.label}</a></li>)}
            </ul>
          </section>
        </div>
        <LearningResources />
      </div>
    </DirectoryWorkspace>
  </main>;
}

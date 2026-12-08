import EtfLearningCatalog from "./EtfLearningCatalog.jsx";
import LearningCourse from "./LearningCourse.jsx";
import LearningResources from "./LearningResources.jsx";
import { DirectoryWorkspace } from "../platform/DirectoryWorkspace.jsx";
import LearningDirectoryNav from "./LearningDirectoryNav.jsx";
import { ETF_CATALOG_ID, LEARNING_PATH } from "./learning-content.js";
import { LEARN_INDEX_PAGES } from "./learning-index-model.js";
import "./etf-learning.css";
import "./learning-directory.css";

const catalogLink = { href: `#${ETF_CATALOG_ID}`, label: "浏览 ETF 主题目录" };

export default function LearningTopicPage({ path }) {
  const topicPath = path === "/learn" ? LEARNING_PATH : path;
  const page = LEARN_INDEX_PAGES.find(item => item.path === topicPath);
  if (!page) return null;

  const hasCatalog = topicPath === LEARNING_PATH;
  return <main className="wt-main sl-learning-workspace">
    <DirectoryWorkspace>
      <LearningDirectoryNav key={topicPath} page={page} />
      <div className="sl-workspace-content">
        <LearningCourse key={topicPath} page={page}
          catalogLink={hasCatalog ? catalogLink : undefined}>
          {hasCatalog && <EtfLearningCatalog />}
        </LearningCourse>
        <LearningResources />
      </div>
    </DirectoryWorkspace>
  </main>;
}

export function LearningPage() {
  return <LearningTopicPage path={LEARNING_PATH} />;
}

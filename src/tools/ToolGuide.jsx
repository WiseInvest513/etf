import { useId } from 'react';
import { Arrow } from '../platform/PlatformUI.jsx';
import { TOOL_GUIDES } from './tool-guides.js';

export default function ToolGuide({ selected, tool, limitsFaq }) {
  const id = useId();
  const guide = TOOL_GUIDES[selected];
  if (!guide) return null;
  const questions = limitsFaq ? limitsFaq.map(({ question, answer }) => [question, answer]) : guide.questions;

  return <section className="pt-tool-guide" aria-labelledby={id}>
    <header className="pt-guide-intro">
      <h2 id={id}>使用说明</h2>
      <p>{guide.intro}</p>
    </header>
    <div className="pt-guide-columns">
      <section className="pt-guide-questions">
        <h3>{limitsFaq ? '常见问题' : '你可能还会问'}</h3>
        {questions.map(([question, answer]) => <details key={question}>
          <summary>{question}</summary>
          <p>{answer}</p>
        </details>)}
        {tool?.note && <details>
          <summary>计算口径与说明</summary>
          <p>{tool.note}</p>
          {tool.source && <a className="tl-jump" href={tool.source[1]} target="_blank" rel="noopener noreferrer">{tool.source[0]}<Arrow external/></a>}
        </details>}
      </section>
      <section className="pt-guide-reading">
        <h3>推荐后续阅读</h3>
        <ul>{guide.reading.map(([title, href, description]) => <li key={href}>
          <a href={href} target="_blank" rel="noopener noreferrer">
            <span><b>{title}</b><small>{description}</small></span>
            <Arrow external/>
          </a>
        </li>)}</ul>
      </section>
    </div>
  </section>;
}

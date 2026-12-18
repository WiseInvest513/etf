import { channelLogo } from '../platform/channel-logo.js';
import { Arrow } from '../platform/PlatformUI.jsx';
import CourseIcon from './CourseIcon.jsx';

export default function CoursePurchaseGuide({ purchase, checklist }) {
  return <div className="sl-purchase-guide">
    <div className={`sl-purchase-routes sl-purchase-routes-${purchase.routes.length}`}>
      {purchase.routes.map(route => <article className={`sl-purchase-route sl-purchase-${route.tone}`} key={route.id}>
        <header>
          <span className="sl-purchase-icon">{route.brand
            ? <img src={channelLogo(route.brand)} alt="" width="32" height="32" loading="lazy" />
            : <CourseIcon name={route.icon} />}</span>
          <div><p>{route.tag}</p><h3>{route.title}</h3></div>
        </header>
        <p className="sl-purchase-obtained"><strong>买到什么</strong>{route.obtained}</p>
        <ol>{route.steps.map((step, index) => <li key={step.title}>
          <span aria-hidden="true">{index + 1}</span><div><h4>{step.title}</h4><p>{step.detail}</p></div>
        </li>)}</ol>
        <p className="sl-purchase-distinction">{route.distinction}</p>
        <a className="sl-purchase-tutorial" href={route.tutorial.href}>{route.tutorial.label}<Arrow external={route.tutorial.href.startsWith('https://')} /></a>
        <a className="sl-source" href={route.source.href}>{route.source.label}<Arrow external /></a>
      </article>)}
    </div>
    <ul className="sl-purchase-checks" aria-label="购买前核对">{checklist.map(item => <li key={item}><CourseIcon name="check" />{item}</li>)}</ul>
    <p className="sl-purchase-note">{purchase.note}</p>
  </div>;
}

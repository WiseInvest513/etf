import { mainSiteOrigin } from '../navigation/main-site.js';
import { Arrow, Emoji, Panel } from '../platform/PlatformUI.jsx';
import '../platform/learning-tools.css';



const ARTICLES = mainSiteOrigin() + '/articles';
const HOLD = '/hold';

// A generated illustration sheet, not a screenshot of UI. All labels and links stay HTML.
function Illustration({ subject, className = '' }) {
  return <span aria-hidden="true" className={`tl-illustration tl-art-${subject} ${className}`} />;
}

function Jump({ href, children, className = '', ...props }) {
  const external = /^https?:/.test(href);
  return <a href={href} className={`tl-jump ${className}`} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})} {...props}>
    {children}<Arrow external={external} />
  </a>;
}

function SectionHeading({ title, children }) {
  return <div className="tl-section-heading"><h2>{title}</h2>{children}</div>;
}



const networkSites = [
  { name: 'WISETICKS', logo: '/wiseticks/brand/wiseticks-icon.svg?v=orbit-c1', description: 'ETF 数据、额度、溢价与投资工具', label: '使用工具', href: '/tools' },
  { name: 'IPO 日历与研究', icon: '🔔', description: '查看美股、港股、A 股新股发行日程及上市历史', label: '查看 IPO', href: '/ipo' },
  { name: 'Wise Witness', icon: '🏦', description: '了解境外银行见证开户方案与流程', label: '了解银行开户', href: mainSiteOrigin() + '/witness' },
  { name: 'Wise SIM', icon: '📱', description: '海外手机卡选购、激活与使用教程', label: '了解手机卡', href: 'https://www.wise-sim.org/' },
];

export default function LearningResources() {
  return <div className="tl-page tl-learning-page sl-resources">
    <section className="tl-section" aria-label="Wise 网站介绍">
      <SectionHeading title="从学习到研究"><span>认识 Wise 的文章主站与公开披露工具</span></SectionHeading>
      <div className="tl-site-pair">
        <Panel title="Wise Invest" icon="📚" tone="blue" className="tl-site-card tl-invest-card">
          <Illustration subject="book"/>
          <h3 className="tl-site-subtitle">文章、教程与系统学习</h3>
          <p className="tl-description">汇集投资基础、ETF、美股、加密资产，以及开户、入金与出海工具教程。想先了解一个问题，从这里开始。</p>
          <div className="tl-category-links">
            <Jump href={`${ARTICLES}/categories/etf/selection`}>投资与市场</Jump><Jump href={`${ARTICLES}/categories/crypto`}>加密与 Web3</Jump>
            <Jump href={`${ARTICLES}/categories/cross-border/brokers`}>开户与资金</Jump><Jump href={`${ARTICLES}/categories/cross-border/preparation`}>工具与出海</Jump>
          </div>
          <div className="tl-site-bottom"><Jump className="wt-button wt-primary" href={ARTICLES}>浏览全部文章</Jump><small>wise-invest.org/articles</small></div>
        </Panel>
        <Panel title="WISE HOLD" icon="🏛️" tone="purple" className="tl-site-card tl-hold-card">
          <Illustration subject="hold"/>
          <h3 className="tl-site-subtitle">公开持仓与披露研究</h3>
          <p className="tl-description">查看机构持仓、政商人物与科技巨头的公开披露，也可以从智慧文集了解投资方法。</p>
          <div className="tl-hold-links">
            <Jump href={`${HOLD}/institutions`}><b>机构持仓</b><span>从 SEC 13F 了解机构配置</span></Jump>
            <div className="tl-hold-people"><div><Jump href={`${HOLD}/celebrities`}>政商名人</Jump><Jump href={`${HOLD}/mag7`}>七巨头</Jump></div><span>人物披露与企业投资版图</span></div>
            <Jump href={mainSiteOrigin() + '/anthology'}><b>智慧文集</b><span>投资文章与经典观点</span></Jump>
          </div>
          <div className="tl-site-bottom"><Jump className="wt-button" href={HOLD}>进入 HOLD</Jump><small>WiseTicks · 持仓频道</small></div>
        </Panel>
      </div>
    </section>
    <section className="tl-section" aria-label="更多 Wise 网站">
      <SectionHeading title="研究与实操，还可以去这里" />
      <Panel className="tl-network-panel" tone="teal">
        {networkSites.map(site => <div key={site.name} className="tl-network-row">
          <h3>{site.logo ? <img src={site.logo} width="24" height="24" alt=""/> : <Emoji>{site.icon}</Emoji>}{site.name}{site.name === 'WISETICKS' ? <span className="wt-pill wt-pill-blue">当前站</span> : null}</h3>
          <p>{site.description}</p><Jump href={site.href}>{site.label}</Jump>
        </div>)}
      </Panel>
      <div className="tl-map-link"><Jump href={`${ARTICLES}/site-guides/wise-sites-and-tools`}>第一次来？查看 Wise 网站使用地图</Jump></div>
    </section>
  </div>;
}

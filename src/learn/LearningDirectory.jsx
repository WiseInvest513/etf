import { Arrow, Emoji, Panel } from '../platform/PlatformUI.jsx';
import { LEARNING_ARTICLES } from './learning-content.js';
import '../platform/learning-tools.css';



const ARTICLES = 'https://www.wise-invest.org/articles';
const ETF_SERIES = `${ARTICLES}/series/nasdaq-investing`;
const STOCK_SERIES = `${ARTICLES}/series/us-stock-zero-to-one`;
const CRYPTO_SERIES = `${ARTICLES}/series/crypto-basics`;
const HOLD = 'https://www.wise-hold.com';
const articleHref = slug => LEARNING_ARTICLES.find(article => article.slug === slug)?.mainUrl || ETF_SERIES;

// A generated illustration sheet, not a screenshot of UI. All labels and links stay HTML.
function Illustration({ subject, className = '' }) {
  return <span aria-hidden="true" className={`tl-illustration tl-art-${subject} ${className}`} />;
}

function Jump({ href, children, className = '', ...props }) {
  const external = href.startsWith('https://');
  return <a href={href} className={`tl-jump ${className}`} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})} {...props}>
    {children}<Arrow external={external} />
  </a>;
}

function SectionHeading({ title, children }) {
  return <div className="tl-section-heading"><h2>{title}</h2>{children}</div>;
}



const learningTracks = [
  { title: 'ETF 与指数', icon: '🧺', art: 'etf', tone: 'blue', description: ['从认识指数，','到比较产品与长期持有。'], href: ETF_SERIES, label: '进入 ETF 学习路线', topics: [
    ['ETF 与纳指、标普基础', articleHref('nasdaq-vs-sp500')],
    ['费用、溢价与回撤', articleHref('limits-premium-nav')],
    ['购买方式与定投计划', articleHref('purchase-routes')],
  ] },
  { title: '美股学习', icon: '📈', art: 'stocks', tone: 'purple', description: ['理清账户、资金和交易的','完整路径。'], href: STOCK_SERIES, label: '进入美股学习路线', topics: [
    ['券商选择与账户准备', `${ARTICLES}/broker`],
    ['银行开户与入金路径', `${ARTICLES}/bank`],
    ['第一笔交易与费用核对', STOCK_SERIES],
  ] },
  { title: '加密资产', icon: '🪙', art: 'crypto', tone: 'amber', description: ['从买币入门，到交易、','转账与风险核对。'], href: CRYPTO_SERIES, label: '进入加密学习路线', topics: [
    ['认识加密资产与交易所', CRYPTO_SERIES],
    ['入金、买卖与资金安全', `${ARTICLES}/crypto`],
    ['钱包、转账与到账核对', CRYPTO_SERIES],
  ] },
];

const networkSites = [
  { name: 'WISETICKS', logo: '/wiseticks/brand/wiseticks-icon.svg', description: 'ETF 数据、额度、溢价与投资工具', label: '使用工具', href: '/tools' },
  { name: 'Wise IPO', icon: '🔔', description: '查看美股、港股、A 股 IPO 与打新攻略', label: '了解 IPO', href: 'https://www.wise-ipo.com/' },
  { name: 'Wise Witness', icon: '🏦', description: '了解境外银行见证开户方案与流程', label: '了解银行开户', href: 'https://www.wise-witness.com/' },
  { name: 'Wise SIM', icon: '📱', description: '海外手机卡选购、激活与使用教程', label: '了解手机卡', href: 'https://www.wise-sim.org/' },
];

export function LearningPage() {
  return <main className="wt-main tl-page tl-learning-page">
    <div className="wt-page-heading"><div><h1>学习中心</h1><p>读教程、查数据、做研究，找到你的下一步。</p></div><Jump href={ARTICLES}>浏览全部文章</Jump></div>
    <section aria-label="学习路线">
      <SectionHeading title="按方向开始学习"><span>完整教程均在 Wise Invest 主站</span></SectionHeading>
      <div className="tl-tracks-grid">
        {learningTracks.map(track => <article key={track.title} className={`wt-card wt-tone-${track.tone} tl-track tl-track-${track.art}`}>
          <div className="tl-track-intro"><div><h3><Emoji>{track.icon}</Emoji>{track.title}</h3><p className="tl-description">{track.description.map(line=><span key={line}>{line}</span>)}</p></div><Illustration subject={track.art}/></div>
          <div className="tl-track-content">
            <div className="tl-topic-links">{track.topics.map(([label, href],index) => <Jump key={label} href={href}><span className="tl-topic-number" aria-hidden="true">{String(index+1).padStart(2,'0')}</span><span>{label}</span></Jump>)}</div>
            <Jump className="wt-button wt-primary" href={track.href}>{track.label}</Jump>
          </div>
        </article>)}
      </div>
    </section>
    <section className="tl-section" aria-label="Wise 网站介绍">
      <SectionHeading title="从学习到研究"><span>认识 Wise 的文章主站与公开披露工具</span></SectionHeading>
      <div className="tl-site-pair">
        <Panel title="Wise Invest" icon="📚" tone="blue" className="tl-site-card tl-invest-card">
          <Illustration subject="book"/>
          <h3 className="tl-site-subtitle">文章、教程与系统学习</h3>
          <p className="tl-description">汇集投资基础、ETF、美股、加密资产，以及开户、入金与出海工具教程。想先了解一个问题，从这里开始。</p>
          <div className="tl-category-links">
            <Jump href={`${ARTICLES}/index`}>投资与市场</Jump><Jump href={`${ARTICLES}/crypto`}>加密与 Web3</Jump>
            <Jump href={`${ARTICLES}/broker`}>开户与资金</Jump><Jump href={`${ARTICLES}/outside`}>工具与出海</Jump>
          </div>
          <div className="tl-site-bottom"><Jump className="wt-button wt-primary" href={ARTICLES}>浏览全部文章</Jump><small>wise-invest.org/articles</small></div>
        </Panel>
        <Panel title="WISE HOLD" icon="🏛️" tone="purple" className="tl-site-card tl-hold-card">
          <Illustration subject="hold"/>
          <h3 className="tl-site-subtitle">公开持仓与投资智慧</h3>
          <p className="tl-description">查看机构持仓、政商人物与科技巨头的公开披露，也可以从智慧文集了解投资方法。</p>
          <div className="tl-hold-links">
            <Jump href={`${HOLD}/institutions`}><b>机构持仓</b><span>从 SEC 13F 了解机构配置</span></Jump>
            <div className="tl-hold-people"><div><Jump href={`${HOLD}/celebrities`}>政商名人</Jump><Jump href={`${HOLD}/mag7`}>七巨头</Jump></div><span>人物披露与企业投资版图</span></div>
            <Jump href={`${HOLD}/wisdom`}><b>智慧文集</b><span>投资文章与经典观点</span></Jump>
          </div>
          <div className="tl-site-bottom"><Jump className="wt-button" href={`${HOLD}/`}>进入 HOLD</Jump><small>wise-hold.com</small></div>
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
      <div className="tl-map-link"><Jump href={`${ARTICLES}/web/EYO11DG3`}>第一次来？查看 Wise 网站使用地图</Jump></div>
    </section>
  </main>;
}

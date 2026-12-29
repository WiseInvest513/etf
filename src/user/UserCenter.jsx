import WiseWordmark from "../platform/WiseWordmark.jsx";
import { useMemo, useRef, useState } from 'react';
import { withMainSiteAttribution } from '../auth/main-site-attribution.js';
import { Arrow, Dialog } from '../platform/PlatformUI.jsx';
import { FOOTER_NAV_GROUPS } from '../platform/platform-model.js';
import { ACCOUNT_GROUPS, accountMetric, flattenAccountFunds, orderedFavorites } from './user-center-model.js';
import './user-center.css';

const NAV_ITEMS = [
  { key: 'overview', label: '我的主页', icon: 'home' },
  { key: 'favorites', label: '我的关注', icon: 'star' },
  { key: 'compare', label: '产品对比', icon: 'compare' },
  { key: 'security', label: '账号与会员', icon: 'shield' },
];
const SHORTCUTS = [
  { label: '查申购额度', description: '确认渠道、额度与数据日期', href: '/tools?view=query&kind=funds', icon: 'list' },
  { label: '算买入成本', description: '拆开费率、佣金与溢价', href: '/tools/cost', icon: 'calculator' },
  { label: '看购买路径', description: '了解 ETF、美股与加密的购买方式', href: '/tools?view=paths', icon: 'route' },
];
function Icon({ name, size = 20 }) {
  const paths = {
    home: <><path d="m3 10 9-7 9 7"/><path d="M5 9v11h14V9M9 20v-7h6v7"/></>,
    star: <path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9Z"/>,
    compare: <path d="M4 7h16m-4-4 4 4-4 4M20 17H4m4-4-4 4 4 4"/>,
    shield: <><path d="m12 3-7.5 3v5.5c0 4.8 3.1 8 7.5 9.5 4.4-1.5 7.5-4.7 7.5-9.5V6Z"/><path d="m8.5 12 2.5 2.5 4.5-5"/></>,
    search: <><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></>,
    close: <path d="m6 6 12 12M18 6 6 18"/>,
    plus: <path d="M12 5v14M5 12h14"/>,
    check: <path d="m5 12 4 4L19 6"/>,
    chart: <path d="M4 4v16h16M7 15l4-5 4 2 5-8"/>,
    grid: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
    globe: <><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/></>,
    layers: <path d="m3 7 9-4 9 4-9 4ZM3 12l9 4 9-4M3 17l9 4 9-4"/>,
    list: <><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></>,
    calculator: <><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 12h1m6 0h1M8 16h1m6 0h1"/></>,
    route: <><circle cx="5" cy="5" r="2"/><circle cx="19" cy="19" r="2"/><path d="M7 5h8a4 4 0 0 1 0 8H9a3 3 0 0 0 0 6h8"/></>,
    book: <path d="M12 5v16M12 5C9 3 5 3 3 4v15c3-1 6-1 9 2 3-3 6-3 9-2V4c-2-1-6-1-9 1Z"/>,
    device: <><rect x="3" y="3" width="18" height="13" rx="2"/><path d="M8 21h8M12 16v5"/></>,
    logout: <path d="M10 4H4v16h6M14 8l4 4-4 4M9 12h11"/>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}
export function UserAvatar({ user = null, email = user?.email || '', size = 34 }) {
  const initial = (user?.name?.trim()?.[0] || email.trim()[0] || 'W').toUpperCase();
  return <span className="uc-avatar" style={{ width: size, height: size, fontSize: Math.max(12, Math.round(size * 0.38)) }} aria-hidden="true">
    {user?.picture ? <img src={user.picture} alt="" referrerPolicy="no-referrer"/> : initial}
  </span>;
}
function SectionHeading({ title, description, action }) {
  return <div className="uc-section-heading"><div><h3>{title}</h3>{description && <p>{description}</p>}</div>{action}</div>;
}
function BrowseProducts({ onClose }) {
  return <div className="uc-browse-grid">{ACCOUNT_GROUPS.map(group => <a key={group.key} href={group.href} onClick={onClose}>
    <Icon name={group.icon}/><div><strong>{group.label}</strong><span>{group.description}</span></div><Arrow/>
  </a>)}</div>;
}
function Ecosystem() {
  return <div className="uc-ecosystem">{FOOTER_NAV_GROUPS.find(group => group.id === 'wise').links.map(link => <a key={link.href} href={link.href} target="_blank" rel="noreferrer">
    <img src={link.icon} width="30" height="30" alt=""/><div><strong>{link.label}</strong><span>{link.description}</span></div><Arrow external/>
  </a>)}</div>;
}
function Metric({ fund, field, suffix }) {
  const metric = accountMetric(fund, field, suffix);
  const tone = field === 'rolling_1y' && Number.isFinite(Number(fund[field])) && fund[field] != null
    ? Number(fund[field]) > 0 ? 'uc-positive' : Number(fund[field]) < 0 ? 'uc-negative' : '' : '';
  return <><strong className={tone}>{metric.text}</strong><small>{metric.date}</small></>;
}
function FavoriteList({ funds, compareCodes, onCompare, onRemove, onClose, compact = false }) {
  return <div className={`uc-favorite-list ${compact ? 'is-compact' : ''}`}>
    {!compact && <div className="uc-list-labels"><span>产品 / 类型</span><span>运行费率 / 资料日期</span><span>近一年滚动 / 日期</span><span>操作</span></div>}
    {funds.map(fund => <article className="uc-favorite-row" key={fund.code}>
      <div className="uc-fund-identity"><a href={fund.href} onClick={onClose}>{fund.name}</a><span><b>{fund.code}</b><span>{fund.categoryLabel}</span></span></div>
      {!compact && <><div className="uc-metric"><span className="uc-mobile-label">运行费率</span><Metric fund={fund} field="fee_rate" suffix="%"/></div><div className="uc-metric"><span className="uc-mobile-label">近一年滚动</span><Metric fund={fund} field="rolling_1y" suffix="%"/></div></>}
      <div className="uc-row-actions"><button className={`uc-button uc-small ${compareCodes.includes(fund.code) ? 'is-selected' : ''}`} aria-label={`${compareCodes.includes(fund.code) ? '移出对比' : '加入对比'} ${fund.code}`} aria-pressed={compareCodes.includes(fund.code)} onClick={() => onCompare(fund.code)}><Icon name={compareCodes.includes(fund.code) ? 'check' : 'plus'} size={16}/>{compareCodes.includes(fund.code) ? '已选' : '对比'}</button>
        {!compact && <button className="uc-icon-button" aria-label={`取消关注 ${fund.code}`} title="取消关注" onClick={() => onRemove(fund.code)}><Icon name="star" size={18}/></button>}
      </div>
    </article>)}
  </div>;
}
function ComparePanel({ all, codes, onChange, onClose }) {
  const funds = codes.map(code => all.find(fund => fund.code === code)).filter(Boolean);
  return <>
    <div className="uc-page-heading"><div><h2>把产品放在一起比较</h2><p>选择 2–4 只基金或 ETF，核对费用、规模与历史表现。</p></div><span className="uc-badge">{funds.length} / 4 已选</span></div>
    <section className="uc-panel"><SectionHeading title="选择产品" description="也可以直接选择未关注的产品。" action={funds.length > 0 && <button className="uc-text-button" onClick={() => onChange([])}>清空选择</button>}/>
      <div className="uc-select-grid">{[0, 1, 2, 3].map(index => <label key={index}><span>产品 {index + 1}{index > 1 && <small>（可选）</small>}</span><select value={codes[index] || ''} onChange={event => { const next = [...codes]; next[index] = event.target.value; onChange(next); }}>
        <option value="">选择产品</option>{ACCOUNT_GROUPS.map(group => <optgroup key={group.key} label={group.label}>{all.filter(fund => fund.categoryKey === group.key).map(fund => <option key={fund.code} value={fund.code} disabled={codes.includes(fund.code) && codes[index] !== fund.code}>{fund.code} · {fund.name}</option>)}</optgroup>)}
      </select></label>)}</div>
    </section>
    {funds.length < 2 ? <section className="uc-compare-start"><Icon name="compare" size={28}/><h3>{funds.length ? '再选一只，就可以开始对比' : '先确定比较对象，再看差异'}</h3><p>尽量选择跟踪同一指数或策略相近的产品。</p><div><span>01 · 看运行费率</span><span>02 · 核对规模与日期</span><span>03 · 比较历史表现</span></div></section> : <>
      <div className="uc-table-scroll" role="region" aria-label="产品对比表，可横向滚动" tabIndex={0}><table className="uc-compare-table"><thead><tr><th scope="col">比较项目</th>{funds.map(fund => <th scope="col" key={fund.code}><a href={fund.href} onClick={onClose}>{fund.code} <Arrow/></a><span>{fund.name}</span></th>)}</tr></thead><tbody>
        <tr><th scope="row">产品类型</th>{funds.map(fund => <td key={fund.code}>{fund.categoryLabel}</td>)}</tr>
        {[['运行费率', 'fee_rate', '%'], ['基金规模', 'scale', ' 亿元'], ['近一年滚动收益', 'rolling_1y', '%'], ['跟踪误差', 'track_error', '%']].map(([label, key, suffix]) => <tr key={key}><th scope="row">{label}</th>{funds.map(fund => <td key={fund.code}><Metric fund={fund} field={key} suffix={suffix}/></td>)}</tr>)}
      </tbody></table></div>
      <p className="uc-note">以上为已载入的产品资料，各指标日期分别展示；空值表示暂无数据。不同策略不宜仅按收益比较，历史表现不代表未来结果。</p>
      <a className="uc-inline-link" href="/tools/cost" onClick={onClose}>下一步：比较实际买入成本 <Arrow/></a>
    </>}
  </>;
}
export default function UserCenter({ user, onClose, onLogout, favorites = [], allFunds = {}, onToggleFavorite, localPreview = false, initialTab = 'overview' }) {
  const [active, setActive] = useState(NAV_ITEMS.some(item => item.key === initialTab) ? initialTab : 'overview');
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [compareCodes, setCompareCodes] = useState([]);
  const [notice, setNotice] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);
  const contentRef = useRef(null);
  const all = useMemo(() => flattenAccountFunds(allFunds), [allFunds]);
  const saved = useMemo(() => orderedFavorites(all, favorites), [all, favorites]);
  const visible = saved.filter(fund => (filter === 'all' || fund.categoryKey === filter) && `${fund.name} ${fund.code}`.toLowerCase().includes(query.trim().toLowerCase()));
  const selectedCount = compareCodes.filter(Boolean).length;
  const missingCount = new Set(favorites).size - saved.length;
  const displayName = user.name || user.email?.split('@')[0] || 'Wise 用户';
  const membership = user.membershipLabel || '普通用户';
  const setTab = tab => { setActive(tab); setNotice(''); contentRef.current?.scrollTo({ top: 0 }); };
  const toggleCompare = code => {
    if (compareCodes.includes(code)) setCompareCodes(current => current.filter(item => item !== code));
    else if (selectedCount < 4) setCompareCodes(current => [...current.filter(Boolean), code]);
    else { setNotice('最多同时对比 4 只产品，可在「产品对比」中调整。'); return; }
    setNotice('');
  };
  const removeFavorite = code => { onToggleFavorite?.(code); setNotice(`已取消关注 ${code}，可在产品列表重新添加。`); };
  const logout = async () => {
    if (localPreview) { onClose(); return; }
    setLoggingOut(true);
    try { const result = await onLogout?.(); if (result === false) setNotice('退出未完成，请稍后重试。'); }
    catch { setNotice('暂时无法退出，请稍后重试。'); }
    finally { setLoggingOut(false); }
  };
  return <Dialog title="个人中心" onClose={onClose} className="uc-dialog">
    <div className="uc-shell">
      <aside className="uc-sidebar">
        <a className="uc-brand" href="/" onClick={onClose} aria-label="WISETICKS 首页"><img src="/wiseticks/brand/wiseticks-icon.svg?v=orbit-c1" width="30" height="30" alt=""/><WiseWordmark/></a>
        <div className="uc-profile"><UserAvatar user={user} size={42}/><div><strong>{displayName}</strong><span>{localPreview ? '本地预览' : membership}</span></div></div>
        <nav className="uc-nav" aria-label="个人中心导航">{NAV_ITEMS.map(item => <button key={item.key} aria-current={active === item.key ? 'page' : undefined} onClick={() => setTab(item.key)}><Icon name={item.icon}/><span>{item.label}</span>{item.key === 'favorites' && saved.length > 0 && <em>{saved.length}</em>}</button>)}</nav>
        <div className="uc-sidebar-foot"><Icon name="device"/><p>关注保存在当前浏览器<br/>更换设备不会同步</p><button className="uc-text-button" disabled={loggingOut} onClick={logout}><Icon name="logout" size={17}/>{localPreview ? '返回网站' : loggingOut ? '正在退出…' : '退出登录'}</button></div>
      </aside>
      <div className="uc-content" ref={contentRef}>
        {active === 'overview' && <>
          <div className="uc-page-heading"><div><h2>你好，{displayName}</h2><p>关注产品、比较差异，找到下一步要用的工具。</p></div><a className="uc-inline-link" href="https://www.wise-invest.org/account?panel=inbox" target="_blank" rel="noopener noreferrer">站内信 <Arrow external/></a><button className="uc-text-button" onClick={() => setTab('security')}>账号设置 <Arrow/></button></div>
          <div className="uc-summary-strip">
            <button onClick={() => { setFilter('all'); setTab('favorites'); }}><Icon name="star"/><span>已关注产品</span><strong>{saved.length}<small>只</small></strong></button>
            <button onClick={() => { setFilter('etfs'); setTab('favorites'); }}><Icon name="layers"/><span>其中场内 ETF</span><strong>{saved.filter(fund => fund.categoryKey === 'etfs').length}<small>只</small></strong></button>
            <button onClick={() => setTab('compare')}><Icon name="compare"/><span>待对比产品</span><strong>{selectedCount}<small>/ 4</small></strong></button>
          </div>
          <div className="uc-home-grid">
            <section className="uc-panel"><SectionHeading title={saved.length ? '最近关注' : '从关注第一个产品开始'} description={saved.length ? '按添加顺序排列，点击名称查看完整资料。' : '在产品列表点击星标，即可在这里集中查看。'} action={saved.length > 0 && <button className="uc-text-button" onClick={() => { setFilter('all'); setTab('favorites'); }}>全部 <Arrow/></button>}/>
              {saved.length ? <FavoriteList funds={saved.slice(0, 4)} compareCodes={compareCodes} onCompare={toggleCompare} onClose={onClose} compact/> : <BrowseProducts onClose={onClose}/>}
              <p className="uc-note uc-local-note"><Icon name="device" size={16}/>仅记录关注的产品代码，无需填写持仓。</p>
            </section>
            <section className="uc-panel uc-tools-panel"><SectionHeading title="接下来，你可以"/>
              <button className="uc-action-row" onClick={() => setTab('compare')}><Icon name="compare"/><span><strong>比较基金与 ETF</strong><small>从费用、规模和历史表现看差异</small></span><Arrow/></button>
              {SHORTCUTS.map(item => <a className="uc-action-row" key={item.href} href={item.href} onClick={onClose}><Icon name={item.icon}/><span><strong>{item.label}</strong><small>{item.description}</small></span><Arrow/></a>)}
            </section>
          </div>
          <section className="uc-explore"><div><Icon name="book"/><strong>把信息变成理解</strong><span>继续探索市场与学习内容</span></div><a href="/stocks" onClick={onClose}>美股研究 <Arrow/></a><a href="/crypto" onClick={onClose}>Web3 动态 <Arrow/></a><a href="/learn" onClick={onClose}>学习中心 <Arrow/></a></section>
          <SectionHeading title="探索 Wise 生态"/><Ecosystem/>
        </>}
        {active === 'favorites' && <>
          <div className="uc-page-heading"><div><h2>我的关注 <span className="uc-title-count">{saved.length}</span></h2><p>集中查看基金与 ETF；关注仅保存在当前浏览器。</p></div><a className="uc-button" href="/nasdaq" onClick={onClose}><Icon name="plus" size={17}/>添加关注</a></div>
          <div className="uc-filters"><label className="uc-search"><Icon name="search"/><input aria-label="搜索关注产品" value={query} onChange={event => setQuery(event.target.value)} placeholder="搜索名称或代码"/>{query && <button className="uc-icon-button" aria-label="清空搜索" onClick={() => setQuery('')}><Icon name="close" size={16}/></button>}</label><div className="uc-filter-buttons">{[{ key: 'all', label: '全部' }, ...ACCOUNT_GROUPS].map(group => <button key={group.key} aria-pressed={filter === group.key} onClick={() => setFilter(group.key)}>{group.label}</button>)}</div></div>
          {missingCount > 0 && <p className="uc-note">另有 {missingCount} 条关注暂未载入资料，已保留记录。</p>}
          {visible.length ? <><FavoriteList funds={visible} compareCodes={compareCodes} onCompare={toggleCompare} onRemove={removeFavorite} onClose={onClose}/><p className="uc-note">资料与指标按各自日期展示，最新申购状态和折溢价请进入产品详情核对。</p></> : saved.length ? <div className="uc-empty"><Icon name="search" size={28}/><h3>没有找到匹配的产品</h3><p>换一个关键词，或查看全部关注。</p><button className="uc-button" onClick={() => { setFilter('all'); setQuery(''); }}>重置筛选</button></div> : <section className="uc-panel"><SectionHeading title="还没有关注产品" description="先浏览一个分类，找到想持续了解的产品后点击星标。"/><BrowseProducts onClose={onClose}/></section>}
        </>}
        {active === 'compare' && <ComparePanel all={all} codes={compareCodes} onChange={setCompareCodes} onClose={onClose}/>}
        {active === 'security' && <>
          <div className="uc-page-heading"><div><h2>账号与会员</h2><p>通过 Wise ID 管理身份，在 Wise 生态中继续探索。</p></div><span className="uc-badge"><Icon name="shield" size={16}/>{localPreview ? '本地预览' : '已登录'}</span></div>
          <div className="uc-account-grid"><section className="uc-panel"><SectionHeading title="账号资料"/>
            <div className="uc-account-profile"><UserAvatar user={user} size={48}/><div><strong>{displayName}</strong><span>{localPreview ? '仅用于本地预览，未创建真实登录会话' : '登录身份由 Wise ID 提供'}</span></div></div>
            <dl className="uc-details"><div><dt>邮箱</dt><dd>{user.email || '未提供'}{!localPreview && <small>{user.emailVerified ? '已验证' : '验证状态待确认'}</small>}</dd></div><div><dt>Wise ID</dt><dd>{localPreview ? '预览身份' : user.wiseUserId || '未提供'}</dd></div><div><dt>账号状态</dt><dd>{localPreview ? '本地开发预览' : '当前已登录'}</dd></div></dl>
            <a className="uc-inline-link" href={withMainSiteAttribution('https://www.wise-invest.org/account', `${window.location.pathname}${window.location.search}`)} target="_blank" rel="noreferrer">前往 Wise ID 管理账号 <Arrow external/></a>
          </section><section className="uc-panel uc-membership"><img src="/wiseticks/brands/wise-vip.webp" width="38" height="38" alt="Wise VIP"/><span className="uc-eyebrow">当前身份</span><h3>{localPreview ? '会员信息待登录后查看' : membership}</h3><p>{localPreview ? '真实账号的会员状态，请登录后查看。' : '这里展示当前登录返回的会员身份，具体权益以会员页面说明为准。'}</p><a className="uc-button uc-primary" href="https://vip.wise-invest.org/join" target="_blank" rel="noreferrer">了解 Wise VIP <Arrow external/></a><span className="uc-note">研究内容与会员服务</span></section></div>
          <section className="uc-panel uc-storage-panel"><SectionHeading title="你的数据，存在哪里"/><div><Icon name="device"/><p><strong>关注保存在当前浏览器</strong><span>更换浏览器或清理网站数据后不会同步；退出账号不会清除本机关注。</span></p></div><div><Icon name="shield"/><p><strong>工具无需提交持仓</strong><span>本页的对比选择只用于本次查看，关闭后不保存。密码由 Wise ID 管理。</span></p></div></section>
          <SectionHeading title="一个 Wise，更多探索"/><Ecosystem/>
          <button className="uc-text-button uc-logout" disabled={loggingOut} onClick={logout}><Icon name="logout" size={18}/>{localPreview ? '关闭个人中心' : loggingOut ? '正在退出…' : '退出当前账号'}</button>
        </>}
        <div className="uc-live-notice" role="status">{notice}</div>
        {selectedCount > 0 && (active === 'overview' || active === 'favorites') && <div className="uc-compare-tray"><span><Icon name="compare"/>已选 {selectedCount} 只产品{selectedCount < 2 && <small>，再选一只开始比较</small>}</span><button className="uc-button uc-primary" onClick={() => setTab('compare')}>查看对比 <Arrow/></button></div>}
      </div>
    </div>
  </Dialog>;
}

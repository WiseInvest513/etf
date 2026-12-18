import { useState } from 'react';
import { FOOTER_NAV_GROUPS } from './platform-model.js';
import { Dialog } from './PlatformUI.jsx';
import WiseWordmark from './WiseWordmark.jsx';
import './platform-footer.css';

export default function PlatformFooter() {
  const [wechat,setWechat]=useState(null);
  return <footer className="wt-footer">
    <div className="wt-footer-inner">
      <div className="wt-footer-main">
        <div className="wt-footer-about">
          <a className="wt-wordmark wt-footer-brand" href="/" aria-label="WiseTicks 首页"><img src="/wiseticks/brand/wiseticks-icon.svg?v=orbit-c1" width="34" height="34" alt=""/><WiseWordmark/></a>
          <p className="wt-footer-description">面向中国投资者的一站式市场信息平台。汇集 ETF、美股与加密资产，整合基金查询、产品比较、加密动态与美股核心资讯，连接市场观察、投资研究与系统学习。</p>
        </div>
        <div className="wt-footer-navigation">
        {FOOTER_NAV_GROUPS.map(group=><nav key={group.id} className={`wt-footer-nav${group.id==='wise'?' wt-footer-sites':group.id==='social'?' wt-footer-social':''}`} aria-labelledby={`wt-footer-${group.id}`}>
          <h2 id={`wt-footer-${group.id}`}>{group.title}</h2>
          <ul>{group.links.map(item=>{
            const external=item.href.startsWith('https://');
            return <li key={item.href} className={item.separate?'wt-footer-separator':undefined}><a className="wt-footer-link" href={item.href} title={item.description} {...(external?{target:'_blank',rel:'noopener noreferrer'}:{})}>{item.icon&&<img className="wt-footer-site-icon" src={item.icon} width="28" height="28" alt="" loading="lazy"/>}<span className="wt-footer-link-copy"><span>{item.label}</span>{group.id==='wise'&&<small>{item.description}</small>}</span></a></li>;
          })}</ul>
          {group.wechat&&<figure className="wt-footer-wechat">
            <button type="button" className="wt-footer-wechat-image" aria-label={`查看${group.wechat.name}公众号二维码大图`} onClick={()=>setWechat(group.wechat)}><img src={group.wechat.preview} width="364" height="133" alt={`微信搜一搜「${group.wechat.name}」，或扫描左侧二维码关注公众号`} loading="lazy"/></button>
            <figcaption><span>个人公众号 · {group.wechat.name}</span><button type="button" onClick={()=>setWechat(group.wechat)}>查看大图</button></figcaption>
          </figure>}
        </nav>)}
        </div>
      </div>
      <div className="wt-footer-bottom"><p className="wt-footer-copyright"><span>© {new Date().getFullYear()} WiseTicks</span><span className="wt-footer-slogan">美股、指数、加密，一站式获取</span></p><p className="wt-footer-disclaimer">仅供参考，不构成任何投资建议。</p></div>
    </div>
    {wechat&&<Dialog title={`微信公众号 · ${wechat.name}`} className="wt-footer-wechat-dialog" onClose={()=>setWechat(null)}><img src={wechat.image} width="1710" height="624" alt={`${wechat.name}微信公众号二维码，微信搜索「${wechat.name}」也可关注`}/><p>微信扫码，或在微信搜一搜「{wechat.name}」。</p></Dialog>}
  </footer>;
}

import { useState, useMemo, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { useAuth } from "./auth/AuthProvider.jsx";
import { currentReturnTo } from "./auth/auth-client.js";
import { withMainSiteAttribution } from "./auth/main-site-attribution.js";
import { VIP_JOIN_URL } from "./navigation/navigationConfig.js";

import QdiiWorkspace from "./etf/QdiiWorkspace.jsx";
import ProductPreview from "./product/ProductPreview.jsx";
import { Dialog } from "./platform/PlatformUI.jsx";
import { exportTime, qdiiExportNotes } from './etf/qdii-export-model.js';

const QDII_FREE_FUND_LIMIT = 12;

function readWatchlist(){
  try {
    const shared=JSON.parse(localStorage.getItem('etf-favorites')||'[]');
    const legacy=localStorage.getItem('qdii_watchlist_migrated_v1')?[]:JSON.parse(localStorage.getItem('qdii_watchlist')||'[]');
    return new Set([...(Array.isArray(shared)?shared:[]),...(Array.isArray(legacy)?legacy:[])]);
  } catch { return new Set(); }
}

function VipUnlockCard({ lockedCount, compact = false }) {
  if (lockedCount <= 0) return null;
  return (
    <div style={{
      margin: compact ? 0 : "14px 0 0",
      padding: compact ? "22px 18px" : "24px 20px",
      borderRadius: compact ? 0 : 16,
      border: compact ? "none" : "1px solid #f3d89a",
      background:"linear-gradient(135deg,rgba(255,251,235,0.98),rgba(239,246,255,0.98))",
      display:"flex", alignItems:"center", justifyContent:"space-between",
      gap:18, flexWrap:"wrap", textAlign:"left",
    }}>
      <div style={{ minWidth:0, flex:"1 1 280px" }}>
        <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:7 }}>
          <span style={{ width:28, height:28, borderRadius:9, display:"inline-flex", alignItems:"center", justifyContent:"center", background:"linear-gradient(135deg,#f59e0b,#f97316)", color:"#fff", fontSize:14 }}>◆</span>
          <span style={{ fontSize:14, fontWeight:800, color:"#1f2937" }}>免费估值已查看完毕</span>
        </div>
        <div style={{ fontSize:12, lineHeight:1.7, color:"#64748b" }}>
          普通用户可查看前 {QDII_FREE_FUND_LIMIT} 只；加入 Wise VIP，解锁其余 {lockedCount} 只基金的完整估值、持仓明细与行情数据。
        </div>
      </div>
      <a
        href={VIP_JOIN_URL}
        style={{
          height:42, padding:"0 20px", borderRadius:12, flexShrink:0,
          display:"inline-flex", alignItems:"center", justifyContent:"center", gap:8,
          background:"linear-gradient(135deg,#1d4ed8,#6d28d9)", color:"#fff",
          textDecoration:"none", fontSize:13, fontWeight:800,
          boxShadow:"0 10px 24px rgba(79,70,229,0.22)",
        }}
      >
        加入 Wise VIP <span aria-hidden="true">→</span>
      </a>
    </div>
  );
}

// 仅用于接口尚未返回前的 UI 兜底。正常情况下以后端 Yahoo marketState
// 为准，避免把美股夏令时/冬令时硬编码进前端。
function getMarketSession() {
  const now = new Date();
  const readClock = (timeZone) => {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone, weekday:"short", hour:"2-digit", minute:"2-digit", hourCycle:"h23",
    }).formatToParts(now);
    const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
    return { weekday:values.weekday, hour:Number(values.hour), minute:Number(values.minute) };
  };
  const china = readClock("Asia/Shanghai");
  const newYork = readClock("America/New_York");
  const weekdays = new Set(["Mon", "Tue", "Wed", "Thu", "Fri"]);
  const chinaHour = china.hour + china.minute / 60;
  const nyHour = newYork.hour + newYork.minute / 60;

  if (weekdays.has(china.weekday) && chinaHour >= 8 && chinaHour < 16) return "a_share";
  if (!weekdays.has(newYork.weekday)) return "weekend";
  if (nyHour >= 4 && nyHour < 9.5) return "pre_market";
  if (nyHour >= 9.5 && nyHour < 16) return "us_open";
  if (nyHour >= 16 && nyHour < 20) return "post_market";
  return "closed";
}

const SESSION_INFO = {
  a_share:     { label:"A股时段",  valLabel:"收盘估值", desc:"美股收盘涨跌幅加权，亚洲持仓按最新行情", color:"#ffffff", bg:"rgba(5,150,105,0.85)",   dot:"#6ee7b7" },
  pre_market:  { label:"美股盘前", valLabel:"盘前估值", desc:"盘前涨跌幅实时加权，5分钟刷新",        color:"#ffffff", bg:"rgba(234,88,12,0.85)",   dot:"#fdba74" },
  us_open:     { label:"美股盘中", valLabel:"盘中估值", desc:"相对前收盘的实时涨跌加权，5分钟刷新",    color:"#ffffff", bg:"rgba(37,99,235,0.85)",   dot:"#93c5fd" },
  post_market: { label:"美股盘后", valLabel:"盘后估值", desc:"盘后涨跌幅实时加权，15分钟刷新",       color:"#ffffff", bg:"rgba(124,58,237,0.85)",  dot:"#c4b5fd" },
  closed:      { label:"美股休市", valLabel:"收盘估值", desc:"收盘数据保持不变，等待盘前开始",       color:"#ffffff", bg:"rgba(107,114,128,0.75)", dot:"#d1d5db" },
  weekend:     { label:"周末休市", valLabel:"收盘估值", desc:"收盘数据保持不变，等待下个交易日",     color:"#ffffff", bg:"rgba(107,114,128,0.75)", dot:"#d1d5db" },
};

function showsLiveValuation(session) {
  return session === "pre_market" || session === "us_open" || session === "post_market";
}

const C = {
  accent:      "#0071e3",
  red:         "#d93025",
  green:       "#1a9e5a",
  text:        "#1d1d1f",
  textMuted:   "#6e6e73",
  textDim:     "#aeaeb2",
  bg:          "#f5f5f7",
  card:        "#ffffff",
  stripe:      "#f5f5f7",
  border:      "#e0e0e5",
  borderLight: "#f0f0f5",
};
const QDII_FUNDS = [
  { code:"017436", name:"华宝纳斯达克精选股票(QDII)A",         fee_rate:1.40, scale:46.2,  ytd_return:26.08,  daily_limit:"3000元",   buy_status:"open" },
  { code:"006555", name:"浦银安盛全球智能科技股票(QDII)A",      fee_rate:1.40, scale:8.7,   ytd_return:43.81,  daily_limit:"500元",    buy_status:"open" },
  { code:"270023", name:"广发全球精选股票(QDII)A",              fee_rate:1.40, scale:104.5, ytd_return:32.39,  daily_limit:"5000元",   buy_status:"open" },
  { code:"017730", name:"嘉实全球产业升级股票(QDII)A",          fee_rate:1.40, scale:7.2,   ytd_return:75.36,  daily_limit:"100元",    buy_status:"open" },
  { code:"012920", name:"易方达全球成长精选混合(QDII)A",         fee_rate:1.40, scale:28.3,  ytd_return:107.95, daily_limit:"50元",     buy_status:"open" },
  { code:"539002", name:"建信新兴市场优选混合(QDII)A",           fee_rate:1.40, scale:4.6,   ytd_return:92.11,  daily_limit:"50元",     buy_status:"open" },
  { code:"006373", name:"国富全球科技互联混合(QDII)人民币A",     fee_rate:1.40, scale:24.3,  ytd_return:53.48,  daily_limit:"100元",    buy_status:"open" },
  { code:"001668", name:"汇添富全球移动互联混合(QDII)A",         fee_rate:1.40, scale:8.2,   ytd_return:43.29,  daily_limit:"5000元",   buy_status:"open" },
  { code:"005698", name:"华夏全球科技先锋混合(QDII)",            fee_rate:1.40, scale:26.3,  ytd_return:52.49,  daily_limit:"10000元",  buy_status:"open" },
  { code:"002891", name:"华夏移动互联灵活配置混合(QDII)A",       fee_rate:1.40, scale:3.1,   ytd_return:120.50, daily_limit:"1000元",   buy_status:"open" },
  { code:"016701", name:"银华海外数字经济量化选股混合(QDII)A",   fee_rate:1.40, scale:11.2,  ytd_return:27.21,  daily_limit:"50000元",  buy_status:"open" },
  { code:"501226", name:"长城全球新能源汽车股票(QDII-LOF)A",    fee_rate:1.40, scale:4.7,   ytd_return:48.21,  daily_limit:"100元",    buy_status:"open" },
  { code:"017144", name:"华宝海外新能源汽车股票(QDII)A",         fee_rate:1.40, scale:2.6,   ytd_return:24.08,  daily_limit:"10000元",  buy_status:"open" },
  { code:"008253", name:"华宝致远混合(QDII)A",                  fee_rate:1.40, scale:1.7,   ytd_return:47.82,  daily_limit:"3000元",   buy_status:"open" },
  { code:"457001", name:"国富亚洲机会股票(QDII)A",               fee_rate:1.40, scale:3.2,   ytd_return:143.79, daily_limit:"200元",    buy_status:"open" },
  { code:"100055", name:"富国全球科技互联网股票(QDII)A",          fee_rate:1.40, scale:10.2,  ytd_return:37.81,  daily_limit:"暂停申购",  buy_status:"suspended" },
  // ── 新增主题型主动 QDII ──
  { code:"004877", name:"汇添富全球医疗混合(QDII)人民币",          fee_rate:1.40, scale:0,     ytd_return:0,      daily_limit:"不限额",    buy_status:"open" },
  { code:"006308", name:"汇添富全球消费混合(QDII)人民币A",          fee_rate:1.40, scale:0,     ytd_return:0,      daily_limit:"不限额",    buy_status:"open" },
  { code:"006309", name:"汇添富全球消费混合(QDII)人民币C",          fee_rate:1.40, scale:0,     ytd_return:0,      daily_limit:"不限额",    buy_status:"open" },
  { code:"018155", name:"创金合信全球医药生物股票发起式(QDII)A",    fee_rate:1.40, scale:0,     ytd_return:0,      daily_limit:"不限额",    buy_status:"open" },
  { code:"018156", name:"创金合信全球医药生物股票发起式(QDII)C",    fee_rate:1.40, scale:0,     ytd_return:0,      daily_limit:"不限额",    buy_status:"open" },
  // ── C 类份额补全 ──
  { code:"017437", name:"华宝纳斯达克精选股票发起式(QDII)C",        fee_rate:1.40, scale:0,     ytd_return:0,      daily_limit:"不限额",    buy_status:"open" },
  { code:"017731", name:"嘉实全球产业升级股票发起式(QDII)C",        fee_rate:1.40, scale:0,     ytd_return:0,      daily_limit:"不限额",    buy_status:"open" },
  { code:"022184", name:"富国全球科技互联网股票(QDII)C",             fee_rate:1.40, scale:0,     ytd_return:0,      daily_limit:"不限额",    buy_status:"open" },
  { code:"016702", name:"银华海外数字经济量化选股混合(QDII)C",       fee_rate:1.40, scale:0,     ytd_return:0,      daily_limit:"不限额",    buy_status:"open" },
  { code:"016823", name:"天弘全球新能源汽车股票(QDII-LOF)C",        fee_rate:1.40, scale:0,     ytd_return:0,      daily_limit:"不限额",    buy_status:"open" },
  { code:"018036", name:"长城全球新能源车股票发起式(QDII)C",         fee_rate:1.40, scale:0,     ytd_return:0,      daily_limit:"不限额",    buy_status:"open" },
  { code:"017145", name:"华宝海外新能源汽车股票发起式(QDII)C",       fee_rate:1.40, scale:0,     ytd_return:0,      daily_limit:"不限额",    buy_status:"open" },
];

// ─── 持仓占位数据 ─────────────────────────────────────────────────────────────
function _qdiiRR(c,x,y,w,h,r=8){
  c.beginPath();c.moveTo(x+r,y);c.lineTo(x+w-r,y);c.arcTo(x+w,y,x+w,y+r,r);
  c.lineTo(x+w,y+h-r);c.arcTo(x+w,y+h,x+w-r,y+h,r);c.lineTo(x+r,y+h);
  c.arcTo(x,y+h,x,y+h-r,r);c.lineTo(x,y+r);c.arcTo(x,y,x+r,y,r);c.closePath();
}
function _qdiiFit(c,v,maxW){
  if(v==null)return'—';const s=String(v);
  if(c.measureText(s).width<=maxW)return s;
  let t=s;while(t.length>1&&c.measureText(t+'…').width>maxW)t=t.slice(0,-1);
  return t+'…';
}

const _QDII_F = '"PingFang SC","Microsoft YaHei","Helvetica Neue",Arial,sans-serif';
function drawQDIIExportCanvas(rows, session, logoImg=null, snapshot={}){
  const W=1200, SC=2, PX=32;
  const F=_QDII_F;
  const BRAND_H=82, TITLE_H=248, CH=66, FH=148;
  const RH=70;
  const H=BRAND_H+TITLE_H+CH+rows.length*RH+FH;

  const cvs=document.createElement('canvas');
  cvs.width=W*SC; cvs.height=H*SC;
  const c=cvs.getContext('2d'); c.scale(SC,SC);

  c.fillStyle='#f0f4ff'; c.fillRect(0,0,W,H);

  // Top accent bar
  const ag=c.createLinearGradient(0,0,W,0);
  ag.addColorStop(0,'#1a56db'); ag.addColorStop(0.5,'#7c3aed'); ag.addColorStop(1,'#4f46e5');
  c.fillStyle=ag; c.fillRect(0,0,W,14);

  // Brand header
  c.fillStyle='#e8eeff'; c.fillRect(0,14,W,BRAND_H-14);
  const brandY=Math.round((14+BRAND_H)/2+28*0.38);
  c.font=`bold 30px ${F}`; c.fillStyle='#1a56db'; c.fillText('Wise',PX,brandY);
  const wW=c.measureText('Wise').width;
  c.font=`bold 30px ${F}`; c.fillStyle='#7c3aed'; c.fillText('Ticks',PX+wW,brandY);
  const eW=c.measureText('Ticks').width;
  c.font=`18px ${F}`; c.fillStyle='#475569'; c.fillText('  @WiseInvest 整理',PX+wW+eW,brandY);
  c.textAlign='right';
  c.font=`bold 18px ${F}`; c.fillStyle='#1a56db'; c.fillText('wise-etf.com',W-PX,brandY);
  c.textAlign='left';

  // Title section
  c.fillStyle='#ffffff'; c.fillRect(0,BRAND_H,W,TITLE_H);
  const lsg=c.createLinearGradient(0,BRAND_H,0,BRAND_H+TITLE_H);
  lsg.addColorStop(0,'#1a56db'); lsg.addColorStop(1,'#7c3aed');
  c.fillStyle=lsg; c.fillRect(0,BRAND_H,7,TITLE_H);
  const TY=BRAND_H+70;
  c.font=`bold 50px ${F}`; c.fillStyle='#111827'; c.fillText('主动型 ',PX+18,TY);
  const t1w=c.measureText('主动型 ').width;
  c.font=`bold 50px ${F}`; c.fillStyle='#1a56db'; c.fillText('QDII',PX+18+t1w,TY);
  const t2w=c.measureText('QDII').width;
  c.font=`bold 50px ${F}`; c.fillStyle='#7c3aed'; c.fillText(' 基金',PX+18+t1w+t2w,TY);
  const t3w=c.measureText(' 基金').width;
  // session label
  const si=SESSION_INFO[session]||SESSION_INFO.weekend;
  c.font=`bold 32px ${F}`; c.fillStyle='#7c3aed';
  c.fillText(`  ·  ${si.valLabel}`,PX+18+t1w+t2w+t3w,TY);
  const dd=`导出于 ${exportTime(new Date().toISOString())}`;
  c.font=`17px ${F}`; c.fillStyle='#64748b';
  c.fillText('数据仅供参考，不构成投资建议',PX+18,BRAND_H+106);
  c.textAlign='right';
  c.font=`bold 17px ${F}`; c.fillStyle='#7c3aed';
  c.fillText('wise-etf.com 查看估值与数据日期 →',W-PX,BRAND_H+106);
  c.textAlign='left';
  c.font=`16px ${F}`;c.fillStyle=snapshot.status==='fresh'?'#475569':'#a05a20';
  qdiiExportNotes(snapshot,rows).forEach((line,index)=>c.fillText(line,PX+18,BRAND_H+132+index*24));

  // Table cols
  const cols=[
    {key:'code',      label:'代码',     w:80,  align:'left'},
    {key:'name',      label:'基金名称', w:330, align:'left'},
    {key:'scale',     label:'规模(亿)', w:90,  align:'right'},
    {key:'rolling_1y',label:'近一年滚动', w:110, align:'right'},
    {key:'daily_limit',label:'每日限额',w:120, align:'center'},
    {key:'valuation', label: si.valLabel, w:160, align:'center'},
  ];
  const totalColW=cols.reduce((s,col)=>s+col.w,0);
  const colSc=(W-PX*2)/totalColW;
  const sCols=cols.map(col=>({...col,w:col.w*colSc}));
  const xp=[]; let cx2=PX; sCols.forEach(col=>{xp.push(cx2);cx2+=col.w;});

  const tableY=BRAND_H+TITLE_H;

  // Table header
  const hg=c.createLinearGradient(0,tableY,W,tableY);
  hg.addColorStop(0,'#102099'); hg.addColorStop(1,'#1a56db');
  c.fillStyle=hg; c.fillRect(0,tableY,W,CH);
  c.font=`bold 17px ${F}`;
  sCols.forEach((col,i)=>{
    c.fillStyle='#e8f0ff'; c.textAlign=col.align;
    const tx=col.align==='right'?xp[i]+col.w-12:col.align==='center'?xp[i]+col.w/2:xp[i]+12;
    c.fillText(col.label,tx,tableY+CH/2+6);
  }); c.textAlign='left';

  // Table rows
  rows.forEach((row,ri)=>{
    const ry=tableY+CH+ri*RH;
    c.fillStyle=ri%2===0?'#ffffff':'#dde8ff'; c.fillRect(0,ry,W,RH);
    c.fillStyle=ri%2===0?'#c5d8ff':'#a8c4f8'; c.fillRect(0,ry,5,RH);
    c.strokeStyle='#b8c8f0'; c.lineWidth=0.7;
    c.beginPath(); c.moveTo(0,ry+RH); c.lineTo(W,ry+RH); c.stroke();
    const tyR=ry+RH/2+7;
    sCols.forEach((col,ci)=>{
      const v=row[col.key];
      c.textAlign=col.align;
      const tx=col.align==='right'?xp[ci]+col.w-12:col.align==='center'?xp[ci]+col.w/2:xp[ci]+12;
      switch(col.key){
        case 'code':
          c.font=`bold 19px ${F}`; c.fillStyle='#1a56db'; c.fillText(v??'—',tx,tyR); break;
        case 'name':
          c.font=`18px ${F}`; c.fillStyle='#111827'; c.fillText(_qdiiFit(c,v??'—',col.w-16),tx,tyR); break;
        case 'scale':
          c.font=`bold 18px ${F}`; c.fillStyle='#1e3a5f';
          c.fillText(v!=null&&v>0?`${parseFloat(v).toFixed(1)}`:'—',tx,tyR); break;
        case 'rolling_1y':{
          const n=v!=null?parseFloat(v):null;
          c.font=`bold 19px ${F}`;
          c.fillStyle=n!=null?(n>0?'#15803d':'#b91c1c'):'#9ca3af';
          c.fillText(n!=null?`${n>0?'+':''}${n.toFixed(1)}%`:'—',tx,tyR); break;}
        case 'daily_limit':
          c.font=`17px ${F}`; c.fillStyle='#334155';
          c.fillText(_qdiiFit(c,v??'—',col.w-14),tx,tyR); break;
        case 'valuation':{
          const val=v!=null?parseFloat(v):null;
          if(val==null){
            c.font=`17px ${F}`; c.fillStyle='#64748b'; c.fillText('估值待确认',tx,tyR);
          } else {
            const pW=Math.round(110), pH=Math.round(36);
            const px2=xp[ci]+(col.w-pW)/2, py2=ry+(RH-pH)/2;
            _qdiiRR(c,px2,py2,pW,pH,pH/2);
            c.fillStyle=val>0?'#dcfce7':val<0?'#fee2e2':'#f1f5f9'; c.fill();
            c.strokeStyle=val>0?'#16a34a':val<0?'#dc2626':'#d1d5db'; c.lineWidth=1.5;
            _qdiiRR(c,px2,py2,pW,pH,pH/2); c.stroke();
            c.font=`bold 19px ${F}`;
            c.fillStyle=val>0?'#15803d':val<0?'#b91c1c':'#475569';
            c.textAlign='center'; c.fillText(`${val>0?'+':''}${val.toFixed(2)}%`,px2+pW/2,py2+24);
          }
          break;}
        default:
          c.font=`16px ${F}`; c.fillStyle='#374151';
          c.fillText(v!=null?String(v):'—',tx,tyR);
      }
      c.textAlign='left';
    });
  });

  // Footer
  const fy=tableY+CH+rows.length*RH;
  const fg=c.createLinearGradient(0,0,W,0);
  fg.addColorStop(0,'#1a56db'); fg.addColorStop(1,'#7c3aed');
  c.fillStyle=fg; c.fillRect(0,fy,W,FH);

  const midY=fy+FH/2;
  if(logoImg){
    const logoH=Math.round(FH*0.32);
    const logoW=Math.round(logoImg.naturalWidth/logoImg.naturalHeight*logoH);
    c.textAlign='center';
    c.font=`bold 28px ${F}`; c.fillStyle='#ffffff';
    const blockTop=midY-28-3-logoH/2;
    c.fillText('@WiseInvest',W/2,blockTop+28);
    c.drawImage(logoImg,(W-logoW)/2,blockTop+28+6,logoW,logoH);
    c.font=`bold 17px ${F}`; c.fillStyle='rgba(255,255,255,0.85)';
    c.fillText('以上平台同名',W/2,blockTop+28+6+logoH+17+2);
    c.font=`13px ${F}`; c.fillStyle='rgba(255,255,255,0.55)';
    c.fillText('数据仅供参考，不构成投资建议',W/2,blockTop+28+6+logoH+17+2+6+13);
    c.font=`bold 16px ${F}`; c.fillStyle='#ffffff';
    c.textAlign='left'; c.fillText('wise-etf.com',PX,midY+22*0.35);
    c.textAlign='right'; c.fillText(dd,W-PX,midY+22*0.35);
  } else {
    c.textAlign='center';
    c.font=`bold 20px ${F}`; c.fillStyle='#ffffff';
    c.fillText(`wise-etf.com  ·  @WiseInvest 整理  ·  ${dd}`,W/2,midY);
    c.font=`14px ${F}`; c.fillStyle='rgba(255,255,255,0.6)';
    c.fillText('数据仅供参考，不构成投资建议',W/2,midY+24);
  }
  c.textAlign='left';
  return cvs;
}

// ─── 主页面 ───────────────────────────────────────────────────────────────────
export default function QDIIPage() {
  const isMobile = window.innerWidth <= 768;
  const CC = C;
  const { user } = useAuth();
  const cacheKey = `qdii_val_cache_v2_${user?.membershipTier || "MEMBER"}`;
  // Store only the code so an open detail drawer always follows the latest
  // snapshot instead of freezing the row object captured at click time.
  const [selectedCode, setSelectedCode] = useState(null);
  const [search, setSearch]           = useState("");

  // ── API 数据 ──
  const [valuations, setValuations]   = useState(() => {
    // 会员级别使用独立缓存，避免账号切换后沿用另一等级的数据。
    try {
      localStorage.removeItem("qdii_val_cache");
      const saved = localStorage.getItem(cacheKey);
      if (saved) return JSON.parse(saved)?.funds || {};
    } catch {
      // Invalid or unavailable local cache is equivalent to a cold start.
    }
    return {};
  });   // { code -> {valuation, holdings, coverage, nav} }
  const [access, setAccess] = useState(() => ({
    isVip: Boolean(user?.isVip),
    freeLimit: QDII_FREE_FUND_LIMIT,
    totalCount: QDII_FUNDS.length,
    visibleCount: user?.isVip ? QDII_FUNDS.length : Math.min(QDII_FREE_FUND_LIMIT, QDII_FUNDS.length),
    lockedCount: user?.isVip ? 0 : Math.max(0, QDII_FUNDS.length - QDII_FREE_FUND_LIMIT),
    visibleCodes: [],
  }));
  const [usActive, setUsActive]       = useState({});   // { code -> {scale, ytd_return, daily_limit, buy_status} }
  const [fxPrice, setFxPrice]         = useState(null);
  const [marketSummary, setMarketSummary] = useState({});
  const [loading, setLoading]         = useState(() => {
    // 有 localStorage 缓存时不显示初始 loading，避免遮盖旧数据
    try { return !localStorage.getItem(cacheKey); } catch { return true; }
  });
  const [updatedAt, setUpdatedAt]     = useState(()=>{try{return JSON.parse(localStorage.getItem(cacheKey))?.updatedAt||null;}catch{return null;}});
  const [marketAsOf, setMarketAsOf]   = useState(()=>{try{return JSON.parse(localStorage.getItem(cacheKey))?.marketAsOf||null;}catch{return null;}});
  const [snapshotStatus, setSnapshotStatus] = useState(() => {
    try { return localStorage.getItem(cacheKey) ? "stale" : "unavailable"; }
    catch { return "unavailable"; }
  });
  const [session, setSession]         = useState(() => getMarketSession());
  const [dark, setDark] = useState(() => {
    try { return localStorage.getItem("qdii_dark") === "1"; } catch { return false; }
  });
  const [simpleMode, setSimpleMode] = useState(false);
  const [watchlistMode, setWatchlistMode] = useState(false);
  const [watchlist, setWatchlist] = useState(readWatchlist);
  useEffect(()=>{
    try {
      if(!localStorage.getItem('qdii_watchlist_migrated_v1')){
        localStorage.setItem('etf-favorites',JSON.stringify([...readWatchlist()]));
        localStorage.setItem('qdii_watchlist_migrated_v1','1');
        window.dispatchEvent(new Event('wiseticks:favorites-changed'));
      }
    } catch { /* Favorites still work without browser storage. */ }
    const sync=()=>setWatchlist(readWatchlist());
    window.addEventListener('wiseticks:favorites-changed',sync);
    return()=>window.removeEventListener('wiseticks:favorites-changed',sync);
  },[]);
  const statusFilter = "all"; // Reserved for a future explicit status filter.
  const [showDonate, setShowDonate] = useState(false);
  const [exportImg, setExportImg] = useState(null);   // { url, filename } | null
  const [exporting, setExporting] = useState(false);

  function toggleWatch(code, e) {
    e.stopPropagation();
    const next=new Set(watchlist);
    next.has(code)?next.delete(code):next.add(code);
    setWatchlist(next);
    try {
      localStorage.setItem('qdii_watchlist',JSON.stringify([...next]));
      localStorage.setItem('etf-favorites',JSON.stringify([...next]));
      window.dispatchEvent(new Event('wiseticks:favorites-changed'));
    } catch { /* Keep the in-memory selection when storage is unavailable. */ }
  }

  function toggleDark() {
    setDark(d => {
      const next = !d;
      try { localStorage.setItem("qdii_dark", next ? "1" : "0"); } catch {
        // Theme persistence is optional.
      }
      return next;
    });
  }


  function handleExport() {
    setExporting(true);
    const rows = filtered;
    const today = new Date().toLocaleDateString('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit'}).replace(/\//g,'-');
    const logoImg = new Image();
    const proceed = (logo) => {
      try {
        const cvs = drawQDIIExportCanvas(rows, session, logo,{status:snapshotStatus,marketAsOf,updatedAt});
        setExportImg({ url: cvs.toDataURL('image/png'), filename: `wise-etf-qdii-${today}.png` });
      } finally {
        setExporting(false);
      }
    };
    logoImg.onload = () => proceed(logoImg);
    logoImg.onerror = () => proceed(null);
    logoImg.src = encodeURI('/@Wise 投资有术 (2).png');
  }

  // 拉估值数据（可被自动刷新复用）
  const fetchValuations = useCallback((showLoading = false) => {
    if (showLoading) setLoading(true);
    return fetch("/api/v2/qdii/valuations", { cache: "no-store" })
      .then(async r => {
        const data = await r.json();
        if (!r.ok) throw new Error(data?.detail || `QDII HTTP ${r.status}`);
        return data;
      })
      .then(data => {
        if (!Array.isArray(data.funds) || data.funds.length === 0) {
          throw new Error(data.error || "QDII snapshot unavailable");
        }
        const map = {};
        (data.funds || []).forEach(f => { map[f.code] = f; });
        setValuations(map);
        const nextAccess = {
          isVip: data.access?.is_vip === true,
          freeLimit: Number(data.access?.free_limit) || QDII_FREE_FUND_LIMIT,
          totalCount: Number(data.access?.total_count) || data.funds.length,
          visibleCount: Number(data.access?.visible_count) || data.funds.length,
          lockedCount: Number(data.access?.locked_count) || 0,
          visibleCodes: Array.isArray(data.access?.visible_codes) ? data.access.visible_codes : data.funds.map(f => f.code),
        };
        setAccess(nextAccess);
        try { localStorage.setItem(cacheKey, JSON.stringify({ funds:map, access:nextAccess, updatedAt:data.updated_at||null,marketAsOf:data.market_as_of||null })); } catch {
          // A valid server snapshot remains usable even if local storage is full.
        }
        setUpdatedAt(data.updated_at || null);
        setMarketAsOf(data.market_as_of || null);
        setSnapshotStatus(data.status || "partial");
        setSession(data.session || getMarketSession());
        setFxPrice(data.fx_price ?? null);
      })
      .catch(e => {
        setSnapshotStatus(current => current === "unavailable" ? "unavailable" : "stale");
        console.warn("[qdii] valuations fetch failed", e);
      })
      .finally(() => { if (showLoading) setLoading(false); });
  }, [cacheKey]);

  // 初始拉取
  useEffect(() => {
    fetchValuations(true);
  }, [fetchValuations]);

  // 后台 cron 每 5/15 分钟采集一次；浏览器只读 Redis/CDN 快照。
  // Vercel 的 cron 启动可能落后整点几十秒，因此不能只在整点读取一次，
  // 否则页面会错过刚发布的快照并继续显示上一轮五分钟。
  useEffect(() => {
    const syncSnapshot = () => fetchValuations(false);
    const timer = setInterval(syncSnapshot, 60 * 1000);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") syncSnapshot();
    };
    window.addEventListener("focus", syncSnapshot);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", syncSnapshot);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [fetchValuations]);

  // 拉美股主动数据（scale/ytd_return/daily_limit/buy_status）
  useEffect(() => {
    fetch("/api/funds/us_active")
      .then(r => r.json())
      .then(data => {
        const map = {};
        (data.data || []).forEach(f => { map[f.code] = f; });
        setUsActive(map);
      })
      .catch(error => console.warn("[qdii] fund metadata fetch failed", error));
  }, []);

  // 拉指数数据（market-sentiment）
  useEffect(() => {
    fetch("/api/market-sentiment")
      .then(r => r.json())
      .then(data => {
        setMarketSummary(data?.data ?? {});
      })
      .catch(error => console.warn("[qdii] market summary fetch failed", error));
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    // Static rows are display-only fallbacks.  The API/catalog union is the
    // authoritative product set, so newly added funds do not disappear merely
    // because this legacy fallback array has not been edited yet.
    const valuationCodes = Object.keys(valuations);
    const fallbackCodes = QDII_FUNDS.slice(0, access.freeLimit).map(f => f.code);
    const permittedCodes = new Set(
      access.isVip
        ? [...QDII_FUNDS.map(f => f.code), ...valuationCodes]
        : (access.visibleCodes.length ? access.visibleCodes : (valuationCodes.length ? valuationCodes.slice(0, access.freeLimit) : fallbackCodes)),
    );
    const productMap = new Map(
      QDII_FUNDS.filter(f => access.isVip || permittedCodes.has(f.code)).map(f => [f.code, f]),
    );
    Object.values(usActive).forEach(f => {
      if (f?.code && (access.isVip || permittedCodes.has(f.code))) {
        productMap.set(f.code, { ...(productMap.get(f.code) || {}), ...f });
      }
    });
    Object.values(valuations).forEach(f => {
      if (f?.code && (access.isVip || permittedCodes.has(f.code))) {
        productMap.set(f.code, { ...(productMap.get(f.code) || {}), ...f });
      }
    });

    // 将 API 估值数据 + 美股主动数据合并进产品目录
    let list = [...productMap.values()].map(f => {
      const api = valuations[f.code] || {};
      const ua  = usActive[f.code]  || {};
      return {
        ...f,
        ...ua,
        // 美股主动 live 数据优先 > QDII valuation API > 静态兜底
        scale:       ua.scale       ?? api.scale       ?? (f.scale      > 0 ? f.scale      : null),
        ytd_return:  ua.annual_return_2025 ?? ua.ytd_return ?? api.annual_return_2025 ?? api.ytd_return ?? (f.ytd_return > 0 ? f.ytd_return : null),
        daily_limit: ua.daily_limit ?? f.daily_limit,
        buy_status:  ua.buy_status  ?? f.buy_status,
        valuation:       api.valuation ?? (showsLiveValuation(session) ? api.live_valuation : api.close_valuation) ?? null,
        valuation_kind:  api.valuation_kind  ?? null,
        valuation_label: api.valuation_label ?? SESSION_INFO[session]?.valLabel ?? "当前估值",
        valuation_basis: api.valuation_basis ?? "previous_close",
        valuation_as_of: api.valuation_as_of ?? null,
        close_valuation: api.close_valuation ?? null,
        live_valuation:  api.live_valuation  ?? null,
        coverage:        api.coverage        ?? null,
        close_coverage:  api.close_coverage  ?? null,
        live_coverage:   api.live_coverage   ?? null,
        quality_grade:   api.quality_grade   ?? null,
        holdings:        api.holdings        ?? null,
        holdings_date:   api.holdings_date   ?? null,
        holdings_source: api.holdings_source ?? null,
        nav: ua.nav ?? api.nav ?? null,
        nav_date: ua.nav_as_of ?? ua.nav_date ?? api.nav_date ?? null,
        nav_published: api.nav_published ?? false,
        data_source:     api.data_source     ?? null,
        gszzl_time:      api.gszzl_time      ?? null,
        trade_date:      api.trade_date      ?? null,
        close_hkt_label: api.close_hkt_label ?? null,
      };
    });

    if (q) list = list.filter(f => f.name.toLowerCase().includes(q) || f.code.includes(q));
    if (statusFilter === "open")      list = list.filter(f => f.buy_status === "open");
    if (statusFilter === "suspended") list = list.filter(f => f.buy_status === "suspended");

    return list;
  }, [search, valuations, usActive, session, access]);

  const selectedFund = useMemo(
    () => selectedCode ? filtered.find(fund => fund.code === selectedCode) || null : null,
    [filtered, selectedCode],
  );

  return (
    <div className="qdii-v2-page">
      <QdiiWorkspace rows={filtered} access={access} market={{...marketSummary,fx:{rate:fxPrice}}} search={search} onSearch={setSearch} loading={loading} snapshotStatus={snapshotStatus} marketAsOf={marketAsOf} updatedAt={updatedAt} sessionLabel={SESSION_INFO[session]?.label||'交易时段待确认'} onOpen={setSelectedCode} watchlist={watchlist} onWatch={toggleWatch} watchlistMode={watchlistMode} onWatchlistMode={()=>setWatchlistMode(value=>!value)} simpleMode={simpleMode} onSimpleMode={()=>setSimpleMode(value=>!value)} onExport={handleExport} exporting={exporting} onDonate={()=>setShowDonate(true)} dark={dark} onTheme={toggleDark}>
        <VipUnlockCard lockedCount={access.lockedCount}/>
      </QdiiWorkspace>
      {selectedFund && <ProductPreview type="fund" code={selectedCode} onClose={()=>setSelectedCode(null)}/>}

      {/* 导出弹窗 */}
      {exportImg&&<Dialog title="估值导出图片" className="qdii-export-dialog" onClose={()=>setExportImg(null)}>
        <img src={exportImg.url} alt="估值导出图" style={{width:'100%',borderRadius:12,display:'block',border:'1px solid #e5e7eb'}}/>
        <div style={{display:'flex',gap:10,marginTop:14,flexWrap:'wrap'}}>
          <a className="pm-button" href={exportImg.url} download={exportImg.filename}>↓ 下载图片</a>
          <button className="pm-button" type="button" onClick={()=>{fetch(exportImg.url).then(r=>r.blob()).then(blob=>navigator.clipboard.write([new ClipboardItem({'image/png':blob})])).catch(()=>{});}}>复制图片</button>
        </div>
      </Dialog>}

      {/* 赞赏弹窗 */}
      {showDonate && createPortal(
        <div
          onClick={() => setShowDonate(false)}
          style={{
            position:"fixed", inset:0, zIndex:9999,
            background:"rgba(0,0,0,0.55)", backdropFilter:"blur(4px)",
            display:"flex", alignItems:"center", justifyContent:"center",
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              background:"#fff", borderRadius:20, padding:"28px 24px",
              maxWidth:320, width:"90%", textAlign:"center",
              boxShadow:"0 24px 60px rgba(0,0,0,0.25)",
              position:"relative",
            }}
          >
            <button
              onClick={() => setShowDonate(false)}
              style={{
                position:"absolute", top:12, right:12,
                width:28, height:28, borderRadius:"50%", border:"none",
                background:"#f3f4f6", color:"#6b7280",
                fontSize:16, cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center",
              }}
            >×</button>
            <div style={{ fontSize:22, marginBottom:6 }}>☕</div>
            <div style={{ fontSize:16, fontWeight:800, color:"#1d1d1f", marginBottom:6 }}>感谢赞赏</div>
            <div style={{ fontSize:13, color:"#6e6e73", lineHeight:1.7, marginBottom:16, fontWeight:600, textAlign:"center" }}>
              如果这个工具对你有帮助<br/>欢迎赞赏支持作者持续迭代更多功能
            </div>
            <img
              src="/donate.jpg"
              alt="收款码"
              style={{ width:"100%", borderRadius:12, display:"block", marginBottom:16 }}
            />
            <div style={{ fontSize:13, color:"#6e6e73", lineHeight:1.9, textAlign:"center", fontWeight:600 }}>
              💡 赞赏用于支付服务器和数据接口费用<br/>Wise 会记住每一个赞赏的朋友
              <div style={{ marginTop:8, color:"#92400e" }}>
                一元两元也是爱 ❤️<br/>五元十元就大爱 🔥
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ── Footer ──────────────────────────────────────────────────────────── */}
      <footer style={{ background: CC.card, borderTop:`1px solid ${CC.border}`, marginTop:40 }}>
        <div style={{ maxWidth:1440, margin:"0 auto", padding: isMobile ? "28px 16px 20px" : "48px 40px 40px",
          display:"grid", gridTemplateColumns: isMobile ? "1fr" : "1fr auto auto", gap: isMobile ? 28 : "48px 72px" }}>

          {/* 品牌介绍 */}
          <div style={{ maxWidth:320 }}>
            <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:14 }}>
              <img src="/wiseticks/brand/wiseticks-icon.svg" width="30" height="30" alt=""/>
              <span style={{ fontSize:18, fontWeight:800, letterSpacing:-0.5, color:CC.text }}>WISE<span style={{ color:"#1a56db" }}>TICKS</span></span>
            </div>
            <p style={{ fontSize:13, color:CC.textMuted, lineHeight:1.85, marginBottom:8 }}>
              中国投资者的美股ETF与QDII基金追踪平台，提供实时估值、费率对比、溢价监控与申购状态追踪。
            </p>
            <p style={{ fontSize:12, color:CC.textDim }}>wise-etf.com</p>
          </div>

          {/* 快速导航 */}
          <div style={{ minWidth:160 }}>
            <div style={{ fontSize:14, fontWeight:700, color:CC.text, marginBottom:16 }}>本站导航</div>
            <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
              {[
                { label:"← 返回首页",    href:"/" },
                { label:"ETF 溢价监控",  href:"/" },
                { label:"基金费率对比",  href:"/" },
              ].map(l => (
                <a key={l.label} href={l.href}
                  style={{ fontSize:13, color:CC.textMuted, textDecoration:"none", transition:"color 0.15s" }}
                  onMouseEnter={e => e.target.style.color = "#1a56db"}
                  onMouseLeave={e => e.target.style.color = CC.textMuted}>
                  {l.label}
                </a>
              ))}
            </div>
          </div>

          {/* 其他平台 */}
          <div style={{ minWidth:160 }}>
            <div style={{ fontSize:14, fontWeight:700, color:CC.text, marginBottom:16 }}>Wise 旗下</div>
            <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
              {[
                { label:"投资主站",     href:withMainSiteAttribution("https://www.wise-invest.org", typeof window === "undefined" ? "/" : currentReturnTo()),  icon:"🌐" },
                { label:"Wise-Witness", href:"https://www.wise-witness.com",  icon:"🏦" },
                { label:"Wise-Hold",    href:"https://www.wise-hold.com",     icon:"📈" },
                { label:"Wise-SIM",     href:"https://www.wise-sim.org",      icon:"📱" },
              ].map(l => (
                <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer"
                  style={{ fontSize:13, color:CC.textMuted, textDecoration:"none", display:"flex", alignItems:"center", gap:7, transition:"color 0.15s" }}
                  onMouseEnter={e => e.currentTarget.style.color = "#1a56db"}
                  onMouseLeave={e => e.currentTarget.style.color = CC.textMuted}>
                  <span>{l.icon}</span>{l.label}
                </a>
              ))}
            </div>
          </div>
        </div>

        <div style={{ borderTop:`1px solid ${CC.border}` }} />
        <div style={{ maxWidth:1440, margin:"0 auto", padding: isMobile ? "12px 16px" : "16px 40px",
          display:"flex", justifyContent:"center", flexDirection:"column", alignItems:"center", gap:4 }}>
          <div style={{ fontSize:11, color:CC.textDim }}>© 2026 wise-etf.com · All rights reserved</div>
          <div style={{ fontSize:11, color:CC.textDim }}>仅提供信息参考，不构成任何投资建议</div>
        </div>
      </footer>

      <style>{`
        @keyframes slideInRight {
          from { transform: translateX(100%); opacity: 0; }
          to   { transform: translateX(0);    opacity: 1; }
        }
        @keyframes pulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50%       { opacity: 0.4; transform: scale(0.85); }
        }
      `}</style>
    </div>
  );
}

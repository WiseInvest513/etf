import {useState} from 'react';
const number=v=>Number.isFinite(v)?v.toLocaleString('zh-CN',{maximumFractionDigits:2}):'—';
export default function VolumeProfile({model,symbol}) {
 const [index,setIndex]=useState(null);
 const profile=model?.volumeProfile;
 if(!profile)return <p className="cr-caption">尚无足够的连续 K 线与成交量来估算分布。</p>;
 const selected=profile.bins[Math.min(index??profile.bins.findIndex(bin=>bin.price===profile.poc),profile.bins.length-1)];
 const max=Math.max(...profile.bins.map(b=>b.volume));
 return <div className="cr-volume-profile">
  <p className="cr-caption">OHLCV 估算 · {model.sampleCount} 根已收盘 · {profile.binCount} 个价位分组。沿价格区间查看成交量分摊；这不是逐笔成交或订单簿。</p>
  <div className="cr-profile-plot" role="img" aria-label={`${symbol} 估算成交分布；下方滑块可逐价位查看`}>
   {profile.bins.map((bin,i)=><span key={i} style={{height:`${max?bin.volume/max*100:0}%`}} className={`${i===index?'is-selected ':''}${bin.price===profile.poc?'is-poc':''}`} title={`${number(bin.lower)} – ${number(bin.upper)} USDT：${number(bin.volume)} ${symbol}`}/>)}
  </div><div className="cr-profile-axis"><span>{number(profile.bins[0].lower)}</span><span>价格 · USDT</span><span>{number(profile.bins.at(-1).upper)}</span></div>
  <label className="cr-profile-slider">查看价位<input aria-label="成交分布价位" type="range" min="0" max={profile.bins.length-1} value={index??profile.bins.findIndex(bin=>bin.price===profile.poc)} onChange={event=>setIndex(Number(event.target.value))}/></label>
  <p className="cr-profile-readout" aria-live="polite"><b>{number(selected.lower)} – {number(selected.upper)} USDT</b><span>估算量 {number(selected.volume)} {symbol} · 占总量 {number(selected.volume/profile.totalVolume*100)}%</span></p>
  <dl className="cr-facts"><div><dt>POC · 估算量最多的价位</dt><dd>{number(profile.poc)}</dd></div><div><dt>约 70% 成交量区域 · VAL – VAH</dt><dd>{number(profile.val)} – {number(profile.vah)}</dd></div></dl>
  <p className="cr-caption">每根 K 线成交量均分到其高低区间经过的分组；从 POC 向相邻分组扩展至至少 70% 总量，本次覆盖 {number(profile.actualCoverage*100)}%。POC 不表示机构成本，也不保证支撑有效。</p>
 </div>;
}

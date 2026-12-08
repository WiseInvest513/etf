import { useEffect, useRef, useState } from 'react';
import { Arrow, Dialog } from '../platform/PlatformUI.jsx';
import { useCryptoResource } from './useCryptoResource.js';
import { CHANNEL_REFRESH_MS, fetchCryptoResource } from './crypto-client.js';
import { beijingTime, mergeNews } from './crypto-model.js';
import { newsPath } from './market-model.js';
import { channelLatest, channelTime, newsDay } from './channel-activity.js';
import ChannelIdentity from './ChannelIdentity.jsx';
import MarketMoveRow from './MarketMoveRow.jsx';

import { NEWS_CHANNELS } from './news-channels.js';
export function ChannelNavigation({ channel, onChange, items = [] }) {
  const activity = useCryptoResource('channels', { delay: 2600, interval: CHANNEL_REFRESH_MS });
  const latest = channelLatest(activity.data?.data?.channels, items, channel);
  return <aside className="cn-channels"><header className="cn-channel-heading"><h2>频道</h2><span>最近更新</span></header><nav aria-label="加密资讯频道">{['新闻', '人物与理财', '交易所公告', '行情异动'].map(group => <div className="cn-channel-group" key={group}><p>{group}</p>{NEWS_CHANNELS.filter(row => row.group === group).map(row => {
    const time = channelTime(latest[row.key]?.latest_at);
    return <button key={row.key} aria-label={row.label} aria-pressed={channel === row.key} onClick={() => onChange(row.key)}><ChannelIdentity channel={row.key} /><span className="cn-channel-name">{row.label}</span><time className="cn-channel-time" dateTime={time.dateTime} title={time.title}>{time.text}</time></button>;
  })}</div>)}</nav><p className="cn-channel-note">{activity.error || activity.data?.status === 'stale' ? '汇总暂未更新 · 保留原始时间' : '北京时间 · 每5分钟更新'}</p></aside>;
}
function dayKey(value) { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(value)); }
function clockText(value) { return new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(new Date(value)); }

function NewsDayHeading({ date, count }) {
  const day = newsDay(date);
  return <header><h2 title={date}>{day.date}</h2><span className="cn-day-context">{day.weekday}{day.relative ? <> · <b>{day.relative}</b></> : ` · ${day.year}`}</span><span className="cn-day-count">{count} 条</span></header>;
}

export function NewsStream({ channel, coin = '', query = '', compact = false, onBrowse }) {
  const feed = useCryptoResource(newsPath({ channel, coin, query }), { delay: 1400, interval: 60000 });
  return <NewsStreamContent feed={feed} channel={channel} coin={coin} query={query} compact={compact} onBrowse={onBrowse} />;
}
export function NewsStreamContent({ feed, channel, coin = '', query = '', compact = false, onBrowse }) {
  const [archive, setArchive] = useState({ items: [], cursor: undefined }), [loadingMore, setLoadingMore] = useState(false), [pageError, setPageError] = useState(''), [selected, setSelected] = useState(null), [english, setEnglish] = useState(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const current = feed.data?.data;
  const stories = mergeNews(current?.items || [], archive.items).sort((a, b) => new Date(b.published_at) - new Date(a.published_at));
  const cursor = archive.cursor === undefined ? current?.next_cursor : archive.cursor;
  const groups = new Map();
  for (const story of compact ? stories.slice(0, 6) : stories) { const date = dayKey(story.published_at); if (!groups.has(date)) groups.set(date, []); groups.get(date).push(story); }
  const loadMore = async () => {
    if (!cursor || loadingMore) return;
    setLoadingMore(true); setPageError('');
    try {
      const path = newsPath({ channel, coin, query, before: cursor });
      let response;
      try { response = await fetchCryptoResource(path); }
      catch (error) {
        if (!error.retryAfter || error.retryAfter > 30) throw error;
        if (!mounted.current) return;
        setPageError(`请求暂忙，${error.retryAfter}秒后自动重试…`);
        await new Promise(resolve => setTimeout(resolve, error.retryAfter * 1000));
        if (!mounted.current) return;
        response = await fetchCryptoResource(path);
      }
      if (mounted.current) {
        setArchive({ items: mergeNews(stories, response.data.items), cursor: response.data.next_cursor === cursor ? null : response.data.next_cursor });
        setPageError(response.status === 'stale' ? '历史页暂未更新，当前显示已缓存的内容。' : '');
      }
    } catch { if (mounted.current) setPageError('历史内容暂时无法加载，请重试。'); }
    finally { if (mounted.current) setLoadingMore(false); }
  };
  return <div className={compact ? 'cn-stream cn-stream-compact' : 'cn-stream'}>
    <div className="cn-feed-state"><span role="status">{feed.error ? '更新失败' : feed.data?.status === 'stale' ? '缓存内容 · 更新暂缓' : feed.loading ? '正在连接…' : compact ? '每分钟更新' : '每60秒更新'}{feed.data?.checked_at ? ` · 检查${compact ? ' ' : '于 '}${beijingTime(feed.data.checked_at)}` : ''}</span><button className="wt-text-button" onClick={feed.refresh}>刷新</button></div>
    {feed.error && <p className="wt-data-notice" role="status">{feed.error}{stories.length ? '，保留上次内容。' : ''}</p>}
    <div aria-busy={feed.loading}>
      {feed.loading && !stories.length ? <p className="cm-empty">正在获取频道内容…</p> : !stories.length && !feed.error ? <p className="cm-empty">当前条件下暂无内容。可清除关键词或币种筛选；关键词检索覆盖近30天。</p> : [...groups].map(([date, items]) => <section className="cn-day" key={date}>
        <NewsDayHeading date={date} count={items.length} />
        <div className={compact ? 'cm-move-list' : 'cn-timeline'}>{items.map(item => compact ? <MarketMoveRow key={item.id} item={item} channel={channel} time={clockText(item.published_at)} onOpen={() => { setSelected(item); setEnglish(false); }} /> : <article key={item.id} className="cn-story">
          <time dateTime={item.published_at}>{clockText(item.published_at)}</time>
          <div className="cn-story-content">
            <img className="cn-timeline-mark" src="/wiseticks/brand/wiseticks-icon.svg?v=orbit-c1" width="18" height="18" alt="WiseTicks" />
            <div className="cn-story-heading">
              <h3><button className="cn-story-title" onClick={() => { setSelected(item); setEnglish(false); }}>{item.title}</button></h3>
              <a className="cn-story-open" href={item.source_url || item.url} target="_blank" rel="noopener noreferrer" title="查看原文" aria-label={`查看原文：${item.title}`}><Arrow external /></a>
            </div>
            {item.text.length > item.title.length && <p className="cn-excerpt">{item.text.slice(item.title.length).trim().slice(0, 160)}</p>}
            {(item.coins?.length > 0 || item.summary_points?.length > 0) && <div className="cn-story-links">
              {(item.coins || []).map((symbol, index) => <span className="cn-coin" key={`${symbol}:${index}`}>{symbol}</span>)}
              {item.summary_points?.length > 0 && <button className="wt-text-button" onClick={() => { setSelected(item); setEnglish(false); }}>AI 公告摘要</button>}
            </div>}
          </div>
        </article>)}</div>
      </section>)}
    </div>
    {pageError && <p className="wt-data-notice" role="status">{pageError}</p>}
    {compact && onBrowse && <div className="cm-panel-footer cm-moves-footer"><span>北京时间 · 最近 {Math.min(stories.length, 6)} 条</span><button className="wt-text-button" onClick={onBrowse}>查看全部<Arrow /></button></div>}
    {!compact && cursor && <button className="wt-button cn-load" disabled={loadingMore} onClick={loadMore}>{loadingMore ? '正在加载…' : '加载更早内容'}</button>}
    {selected && <Dialog className="cn-detail" title="资讯详情" onClose={() => setSelected(null)}><p className="cm-muted">{beijingTime(selected.published_at, { full: true })}（北京时间）</p>{selected.text_en && selected.text_en !== selected.text && <div className="cm-controls" role="group" aria-label="资讯语言"><button aria-pressed={!english} onClick={() => setEnglish(false)}>中文 / 默认</button><button aria-pressed={english} onClick={() => setEnglish(true)}>English</button></div>}<p className="cn-detail-body">{english ? selected.text_en : selected.text}</p>{selected.summary_points?.length > 0 && <section className="cn-summary"><h3>AI 公告摘要</h3><ul>{selected.summary_points.map((point, index) => <li key={index}>{point}</li>)}</ul><p>AI 生成，可能有误；活动期限、资格、利率和额度以原公告为准。</p></section>}<div className="wt-button-row">{selected.source_url && <a className="wt-button wt-primary" href={selected.source_url} target="_blank" rel="noopener noreferrer">查看原文<Arrow external /></a>}<a className="wt-button" href={selected.url} target="_blank" rel="noopener noreferrer">查看完整内容<Arrow external /></a></div></Dialog>}
  </div>;
}

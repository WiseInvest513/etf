import { useState } from 'react';
import { HoldPosterShare } from '../hold/HoldShare.jsx';
import { ipoShareUrl, shareFilename, shareHeading } from './ipo-share-link.js';
import './ipo-share.css';

const descriptions = {
  detail: '发行条款、关键日期与已披露的上市表现。仅包含公开资料。',
  calendar: '所选日期所在周的申购、定价与上市日程。按市场当地日期排列。',
  ranking: '保留当前榜单的排序、名次和对照指标。',
  history: '首日胜率、破发家数与趋势图。缺少首日收盘数据的记录不参与统计。',
  compare: '对比所选公司的发行价格、市场日程与首日表现。金额按原币列示。',
};

export function IPOShare({ buttonLabel = '分享', path, ...view }) {
  // Freeze one copy of the current view at the moment the dialog is opened.
  // Route effects can update the address after render. Background refreshes
  // should not replace a PNG while the user is inspecting it.
  const [preview, setPreview] = useState(null);
  function capture(event) {
    if (!event.target.closest('.hold-share-trigger')) return;
    const url = ipoShareUrl(window.location.href, typeof path === 'function' ? path() : path);
    setPreview({
      title: shareHeading(view), filename: shareFilename(view), path: url,
      description: descriptions[view.kind],
      renderCanvas: async () => {
        const { renderIpoPoster } = await import('./ipo-share-poster.js');
        return renderIpoPoster(view);
      },
    });
  }
  return <span className="ipo-share-action" onClickCapture={capture}>
    <HoldPosterShare path="/ipo" {...preview} buttonLabel={buttonLabel}/>
  </span>;
}

export default IPOShare;

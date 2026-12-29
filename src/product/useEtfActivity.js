import { marketBlocked } from './etf-activity.js';
import { useEffect, useRef } from 'react';
import { trackEtf } from '../tools/tool-events.js';

// Require a trusted gesture and a visible, unobscured reading. Scroll restoration,
// hydration, API refresh and synthetic DOM clicks never count as engagement.
function readingVisible() {
  return [...document.querySelectorAll('[data-etf-reading="valid"]')].some(node => {
    const box = node.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    return box.width > 0 && box.height > 0 && node.contains(document.elementFromPoint(x, y));
  });
}

export function useEtfActivity(active, compareList) {
  const previous = useRef(compareList);
  useEffect(() => {
    if (active && compareList.length > previous.current.length) trackEtf('etf_compare_add');
    previous.current = compareList;
  }, [active, compareList]);

  useEffect(() => {
    if (!active) return;
    let viewed = false;
    let frame;
    function interact(event) {
      if (!event.isTrusted || marketBlocked(document, event.target)) return;
      if (event.type === 'click' || (event.type === 'auxclick' && event.button === 1)) {
        const link = event.target.closest('a');
        if (link?.closest('.pm-premium-ranks')) trackEtf('etf_rank_detail');
        else if (link?.closest('.tab-content .wm-market-table tbody, .tab-content .wt-data-table tbody')
          && /^\/etf\/\d{6}$/.test(link.pathname)) trackEtf('etf_list_detail');
        const summary = event.target.closest('.pm-premium-ranks summary');
        if (summary && !summary.parentElement.open && event.type === 'click') trackEtf('etf_rank_open');
      }
      if (viewed || event.type === 'auxclick' || event.type === 'keydown' && event.repeat) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!viewed && !marketBlocked(document) && readingVisible()) {
          viewed = true;
          trackEtf('etf_market_view');
        }
      });
    }
    const types = ['click', 'auxclick', 'keydown', 'wheel', 'touchmove'];
    for (const type of types) document.addEventListener(type, interact, {capture:true, passive:true});
    return () => {
      cancelAnimationFrame(frame);
      for (const type of types) document.removeEventListener(type, interact, true);
    };
  }, [active]);
}

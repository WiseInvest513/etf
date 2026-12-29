// Anonymous same-tab handoff. No visitor IDs, search terms, URLs or product data.
const origins = new Set(['article','tools','home','questions','other','premium_nav','qqq_buying']);
const actions = new Set(['query_success','compare_add','history_view']);
const key = 'wise:handoff:v1';
const ttl = 30 * 60 * 1000;
const day = time => Math.floor((time + 8 * 3600000) / 86400000);

function isPublic(location) {
  return !/^\/(?:admin|login|account|oauth|api)(?:\/|$)/i.test(location.pathname)
    && !location.searchParams.has('access_token')
    && !(location.searchParams.has('code') && location.searchParams.has('state'));
}

function live(state, now) {
  return origins.has(state?.source) && Array.isArray(state.done) && state.done.every(v=>actions.has(v))
    && Number.isSafeInteger(state.start) && state.start <= now && now - state.start < ttl
    && day(now) === day(state.start);
}

function send(win,source,action) {
  if (typeof win.a7s !== 'function') return false;
  win.a7s('wi_' + source + '_' + action, {});
  return true;
}

export function createArrival(win, clock = Date.now) {
  let state = null;
  let initialized = false;
  let stored = false;
  function read() {
    try {
      const value = JSON.parse(win.sessionStorage.getItem(key));
      if (live(value,clock())) return {source:value.source,start:value.start,done:value.done};
    } catch { /* No valid saved handoff. */ }
    return null;
  }
  function save(value) {
    state = value;
    stored = false;
    try {
      if (value) win.sessionStorage.setItem(key,JSON.stringify(value));
      else win.sessionStorage.removeItem(key);
      stored = Boolean(value);
    } catch { /* Same-document only when storage is unavailable. */ }
  }
  function start() {
    if (initialized) return;
    initialized = true;
    try {
      const url = new URL(win.location.href);
      if (!isPublic(url)) return save(null);
      const tags = url.searchParams.getAll('wi_from');
      const source = tags.length === 1 && origins.has(tags[0]) ? tags[0] : null;
      const nav = win.performance?.getEntriesByType?.('navigation')?.[0]?.type;
      const ref = win.document.referrer ? new URL(win.document.referrer).origin : '';
      const internal = ref === url.origin || nav === 'reload' || nav === 'back_forward';
      const fromMain = !ref || ['https://www.wise-invest.org','https://wise-invest.org'].includes(ref);
      const previous = read();
      if (!source) {
        save(!tags.length && internal ? previous : null);
        return;
      }
      // Only consume our marker. Don't re-encode the original query or fragment.
      const kept = url.search.slice(1).split('&').filter(item => !new URLSearchParams(item).has('wi_from'));
      win.history.replaceState(win.history.state,'',url.pathname + (kept.length ? '?' + kept.join('&') : '') + url.hash);
      if (!fromMain || nav === 'reload' || nav === 'back_forward') {
        save(internal ? previous : null);
        return;
      }
      if (previous?.source === source) return save(previous);
      save(null);
      function arrive() {
        if (win.document.hidden || win.document.prerendering) return;
        win.document.removeEventListener('visibilitychange',arrive);
        win.document.removeEventListener('prerenderingchange',arrive);
        try {
          if (isPublic(new URL(win.location.href)) && send(win,source,'arrival')) {
            save({source,start:clock(),done:[]});
          }
        } catch { /* No downstream attribution after a failed arrival. */ }
      }
      win.document.addEventListener('visibilitychange',arrive);
      win.document.addEventListener('prerenderingchange',arrive);
      arrive();
    } catch { save(null); }
  }
  function record(action) {
    if (!state || !actions.has(action) || state.done.includes(action)) return;
    try {
      // A BFCache document may hold older flags than the last same-tab page.
      if (stored) {
        const latest = read();
        if (!latest || latest.start !== state.start || latest.source !== state.source) return;
        state = latest;
        if (state.done.includes(action)) return;
      }
      if (!live(state,clock()) || !isPublic(new URL(win.location.href))) return save(null);
      if (!win.document.hidden && send(win,state.source,action)) save({...state,done:[...state.done,action]});
    } catch { /* Tracking never affects the action. */ }
  }
  return {start,record};
}

export const wiseArrival = typeof window === 'undefined' ? null : createArrival(window);

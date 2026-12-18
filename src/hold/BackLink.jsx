// Keep the exact list entry, its filters and scroll position when it exists in this tab.
export function BackLink({href,label}){
  const entry=window.navigation?.currentEntry;
  const previous=entry?window.navigation.entries()[entry.index-1]?.url:(history.length>1?document.referrer:null);
  const ref=previous?new URL(previous):null;
  const internal=ref?.origin===location.origin&&/^\/hold(?:\/|$)/.test(ref.pathname)&&ref.pathname!==location.pathname;
  const direct=internal&&ref.pathname===href;
  function back(e){
    if(!internal||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
    e.preventDefault();
    history.back();
  }
  return <a className="hold-return" href={internal?ref.href:href} onClick={back}>
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M20 12H4M11 5l-7 7 7 7"/></svg>
    {internal&&!direct?'返回上一页':'返回'+label}
  </a>;
}

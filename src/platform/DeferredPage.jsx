import { Suspense } from "react";

export default function DeferredPage({ children, compact = false }) {
  return (
    <Suspense fallback={(
      <div role="status" aria-live="polite" style={{
        minHeight:compact?280:"100dvh",
        display:"grid", placeItems:"center",
        padding:24, background:compact?"transparent":"#f7f9fc",
      }}>
        <div style={{ display:"flex", alignItems:"center", gap:10, color:"#64748b", fontSize:13, fontWeight:650 }}>
          <span aria-hidden="true" style={{ width:18, height:18, borderRadius:"50%", border:"2px solid #dbe4f4", borderTopColor:"#315bd6", animation:"routeLoadingSpin .7s linear infinite" }}/>
          正在加载页面…
        </div>
        <style>{`@keyframes routeLoadingSpin{to{transform:rotate(360deg)}}`}</style>
      </div>
    )}>
      {children}
    </Suspense>
  );
}

import { lazy, Suspense } from "react";

const ChartRenderer = lazy(() => import("./ChartRenderer.jsx"));

export default function DeferredChart({ height, children }) {
  return (
    <Suspense fallback={
      <div role="status" style={{ height, display: "grid", placeItems: "center", fontSize: "var(--wt-font-caption, 14px)", color: "var(--wt-muted, #64748b)" }}>
        正在加载图表…
      </div>
    }>
      <ChartRenderer>{children}</ChartRenderer>
    </Suspense>
  );
}

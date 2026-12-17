// next/web-vitals on the web-vitals package, as Next.js 16's useReportWebVitals does it with its compiled
// copy (which assumes webpack's __dirname and fails in a Vite client). Written by the Next.js to TanStack
// Start codemod.
import { useEffect } from "react";
import { onCLS, onFCP, onINP, onLCP, onTTFB, type Metric } from "web-vitals";
import { requireClientComponent } from "./client-hook";

export type NextWebVitalsMetric = Metric;

export function useReportWebVitals(reportWebVitalsFn: (metric: Metric) => void): void {
  requireClientComponent("useReportWebVitals");
  useEffect(() => {
    onCLS(reportWebVitalsFn);
    onLCP(reportWebVitalsFn);
    onINP(reportWebVitalsFn);
    onFCP(reportWebVitalsFn);
    onTTFB(reportWebVitalsFn);
  }, [reportWebVitalsFn]);
}

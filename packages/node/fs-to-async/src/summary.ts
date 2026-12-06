import type { LanguageReport, Reason, ReportLine } from "./migrate.ts";

function count(byReason: Partial<Record<Reason, number>>, reason: Reason, by: number): void {
  byReason[reason] = (Object.prototype.hasOwnProperty.call(byReason, reason) ? byReason[reason]! : 0) + by;
}

/** A language step's report as the step gives it back: frozen. */
export type StepReport = {
  readonly [K in keyof LanguageReport]: LanguageReport[K] extends ReadonlyArray<infer T> ? ReadonlyArray<Readonly<T>> : Readonly<LanguageReport[K]>;
};

export interface Summary {
  found: number;
  converted: number;
  functionsMadeAsync: number;
  sitesAwaited: number;
  byReason: Partial<Record<Reason, number>>;
  reported: ReportLine[];
  languages: LanguageReport[];
}

/** The run's report: totals over the language steps, and every report line. */
export function summarize(reports: ReadonlyArray<StepReport>): Summary {
  const out: Summary = { found: 0, converted: 0, functionsMadeAsync: 0, sitesAwaited: 0, byReason: Object.create(null) as Summary["byReason"], reported: [], languages: [] };
  for (const report of reports) {
    out.found += report.found;
    out.converted += report.converted;
    out.functionsMadeAsync += report.functionsMadeAsync;
    out.sitesAwaited += report.sitesAwaited;
    for (const [reason, n] of Object.entries(report.byReason) as [Reason, number][]) {
      count(out.byReason, reason, n);
    }
    out.reported.push(...report.reported.map((line) => ({ ...line })));
    out.languages.push(JSON.parse(JSON.stringify(report)) as LanguageReport);
  }
  return out;
}

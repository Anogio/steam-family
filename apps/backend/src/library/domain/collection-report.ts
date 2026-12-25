export type CollectionOutcome =
  { kind: 'success'; gameCount: number } | { kind: 'unavailable' } | { kind: 'error' };

export interface CollectionReport {
  selected: number;
  successful: number;
  unavailable: number;
  errors: number;
  /** Percentage of the selected accounts, or `null` when there are none. */
  unavailableRate: number | null;
}

export function summarizeCollection(outcomes: CollectionOutcome[]): CollectionReport {
  const count = (kind: CollectionOutcome['kind']) =>
    outcomes.filter((outcome) => outcome.kind === kind).length;
  const unavailable = count('unavailable');
  const selected = outcomes.length;
  return {
    selected,
    successful: count('success'),
    unavailable,
    errors: count('error'),
    unavailableRate: selected === 0 ? null : (unavailable / selected) * 100,
  };
}

export function exitCodeFor(report: CollectionReport): number {
  return report.errors > 0 ? 1 : 0;
}

export function formatReport(report: CollectionReport): string {
  const rate = report.unavailableRate === null ? 'n/a' : `${report.unavailableRate.toFixed(1)}%`;
  const lines: [string, string | number][] = [
    ['Accounts selected:', report.selected],
    ['Successful:', report.successful],
    ['Private/unavailable:', report.unavailable],
    ['Unexpected errors:', report.errors],
    ['Private/unavailable rate:', rate],
    ['Exit code:', exitCodeFor(report)],
  ];
  const body = lines.map(([label, value]) => `${label.padEnd(26)}${value}`);
  return ['Daily collection completed', '', ...body].join('\n');
}

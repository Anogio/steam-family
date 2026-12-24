import { expect, test } from 'vitest';
import {
  type CollectionOutcome,
  exitCodeFor,
  formatReport,
  summarizeCollection,
} from './collection-report.ts';

const repeat = (outcome: CollectionOutcome, times: number) =>
  Array.from({ length: times }, () => outcome);

test('reports counts, rate and a failing exit code', () => {
  const report = summarizeCollection([
    ...repeat({ kind: 'success', gameCount: 3 }, 39),
    ...repeat({ kind: 'unavailable' }, 7),
    ...repeat({ kind: 'error' }, 2),
  ]);
  expect(formatReport(report)).toBe(
    [
      'Daily collection completed',
      '',
      'Accounts selected:        48',
      'Accounts attempted:       48',
      'Successful:               39',
      'Private/unavailable:      7',
      'Unexpected errors:        2',
      'Private/unavailable rate: 14.6%',
      'Exit code:                1',
    ].join('\n'),
  );
});

test('unavailable libraries alone do not fail the run', () => {
  expect(exitCodeFor(summarizeCollection([{ kind: 'unavailable' }]))).toBe(0);
});

test('leaves accounts skipped because of a lock out of the rate', () => {
  const report = summarizeCollection([{ kind: 'unavailable' }, { kind: 'already_running' }]);
  expect(report).toMatchObject({ selected: 2, attempted: 1, unavailableRate: 100 });
});

test('has no rate when nothing was attempted', () => {
  const report = summarizeCollection([]);
  expect(report.unavailableRate).toBeNull();
  expect(formatReport(report)).toContain('Private/unavailable rate: n/a');
});

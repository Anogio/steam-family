import type { Game, Tag } from '@steam-family/api-types';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { isTagged, TagChoices } from './tag-choices';

const game = { appid: 10, tagIds: [] as string[] } as Game;
const coop: Tag = { id: 'coop', name: 'Co-op', gameCount: 0 };
const shooter: Tag = { id: 'shooter', name: 'Shooter', gameCount: 0 };

/** Requests wait for the test to answer them. */
function setUp() {
  const requests: { request: string; succeed: () => void; fail: (cause: string) => void }[] = [];
  const onShown = vi.fn();
  const choices = new TagChoices({
    save: ({ tag, wanted }) =>
      new Promise((resolve, reject) => {
        requests.push({
          request: `${wanted ? '+' : '-'}${tag.id}`,
          succeed: resolve,
          fail: reject,
        });
      }),
    isTemporary: (cause) => cause === 'offline',
    onShown,
  });
  const sent = () => requests.map(({ request }) => request);
  const answer = async (outcome: 'ok' | 'offline' | 'refused', index = requests.length - 1) => {
    if (outcome === 'ok') requests[index]?.succeed();
    else requests[index]?.fail(outcome);
    await vi.advanceTimersByTimeAsync(0);
  };
  const state = (tag = coop) => [
    isTagged(choices.getAll(), game, tag.id),
    choices.getAll().get(`10/${tag.id}`)?.status,
  ];
  return { choices, onShown, sent, answer, state };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

test('shows a choice before it is saved, without holding up other tags', async () => {
  const { choices, sent, answer, state } = setUp();
  choices.choose(game, coop, true);
  choices.choose(game, shooter, true);
  expect([state(coop), state(shooter)]).toEqual([
    [true, 'saving'],
    [true, 'saving'],
  ]);
  expect(sent()).toEqual(['+coop', '+shooter']);
  await answer('ok', 0);
  expect([state(coop), state(shooter)]).toEqual([
    [true, 'saved'],
    [true, 'saving'],
  ]);
});

test('saves the last choice after the one that is on its way', async () => {
  const { choices, sent, answer, state } = setUp();
  choices.choose(game, coop, true);
  choices.choose(game, coop, false);
  expect(sent()).toEqual(['+coop']);
  await answer('ok');
  expect(sent()).toEqual(['+coop', '-coop']);
  await answer('ok');
  expect(state()).toEqual([false, 'saved']);
});

test('skips a change of mind that ends where it started', async () => {
  const { choices, sent, answer, state } = setUp();
  choices.choose(game, coop, true);
  choices.choose(game, coop, false);
  choices.choose(game, coop, true);
  await answer('ok');
  expect(sent()).toEqual(['+coop']);
  expect(state()).toEqual([true, 'saved']);
});

test('tries again when the connection is lost', async () => {
  const { choices, sent, answer, state } = setUp();
  choices.choose(game, coop, true);
  await answer('offline');
  expect(state()).toEqual([true, 'saving']);
  await vi.advanceTimersByTimeAsync(1_000);
  await answer('ok');
  expect(sent()).toEqual(['+coop', '+coop']);
  expect(state()).toEqual([true, 'saved']);
});

test('takes a choice back when it cannot be saved, and can try again', async () => {
  const { choices, onShown, sent, answer, state } = setUp();
  choices.choose(game, coop, true);
  for (const delay of [1_000, 3_000, 0]) {
    await answer('offline');
    await vi.advanceTimersByTimeAsync(delay);
  }
  expect(sent()).toHaveLength(3);
  expect(state()).toEqual([false, 'failed']);
  expect(onShown.mock.calls).toEqual([
    [coop, true],
    [coop, false],
  ]);
  choices.choose(game, coop, true);
  await answer('ok');
  expect(state()).toEqual([true, 'saved']);
});

test('does not repeat a request that the server refused', async () => {
  const { choices, sent, answer, state } = setUp();
  choices.choose(game, coop, true);
  await answer('refused');
  await vi.advanceTimersByTimeAsync(10_000);
  expect(sent()).toEqual(['+coop']);
  expect(state()).toEqual([false, 'failed']);
  choices.dismissFailures();
  expect(state()).toEqual([false, undefined]);
});

test('sends a change of mind even if the first choice seemed to fail', async () => {
  const { choices, sent, answer, state } = setUp();
  choices.choose(game, coop, true);
  choices.choose(game, coop, false);
  await answer('offline');
  await vi.advanceTimersByTimeAsync(1_000);
  // The first request may have arrived without its answer coming back.
  expect(sent()).toEqual(['+coop', '-coop']);
  await answer('ok');
  expect(state()).toEqual([false, 'saved']);
});

import { expect, test } from 'vitest';
import { listAdvisedAppids, parseAdvisorText } from './advisor-text';

test('reads paragraphs, lists, bold text and games', () => {
  expect(
    parseAdvisorText(
      'Play [Hades](game:1145360), **really**.\n\n- **[Celeste](game:504230)** too\n- Other',
    ),
  ).toEqual([
    {
      kind: 'paragraph',
      parts: [
        { kind: 'text', text: 'Play ' },
        { kind: 'game', text: 'Hades', appid: 1145360 },
        { kind: 'text', text: ', ' },
        { kind: 'strong', text: 'really' },
        { kind: 'text', text: '.' },
      ],
    },
    {
      kind: 'list',
      items: [
        [
          { kind: 'game', text: 'Celeste', appid: 504230 },
          { kind: 'text', text: ' too' },
        ],
        [{ kind: 'text', text: 'Other' }],
      ],
    },
  ]);
});

test('makes no link to anything but a game', () => {
  const text = 'See [this](https://example.com) and <b>that</b>';
  expect(parseAdvisorText(text)).toEqual([{ kind: 'paragraph', parts: [{ kind: 'text', text }] }]);
});

test.each([
  'Play [Hades',
  'Play [Hades]',
  'Play [Hades](ga',
  'Play [Hades](game:11453',
  'Play **Hades',
  'Play **Hades*',
])('hides the unfinished formatting of %s while it arrives', (text) => {
  expect(parseAdvisorText(text, false)).toEqual([
    { kind: 'paragraph', parts: [{ kind: 'text', text: 'Play Hades' }] },
  ]);
});

test('lists each suggested game once, in order', () => {
  expect(listAdvisedAppids('[B](game:2) or [A](game:1), but [B](game:2)')).toEqual([2, 1]);
});

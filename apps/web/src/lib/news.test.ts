import { expect, test } from 'vitest';
import { newsPath, parseNewsKind } from './news';

test('only known kinds of news are taken from the address', () => {
  expect(parseNewsKind('comment')).toBe('comment');
  for (const value of ['other', 'toString', '', undefined, ['comment', 'games_added']]) {
    expect(parseNewsKind(value)).toBeUndefined();
  }
});

test('newsPath only names the kind when there is one', () => {
  expect(newsPath('f1', undefined)).toBe('/families/f1/news?offset=0');
  expect(newsPath('f1', 'comment', 20)).toBe('/families/f1/news?offset=20&kind=comment');
});

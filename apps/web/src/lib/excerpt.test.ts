import { expect, test } from 'vitest';
import { excerpt } from './excerpt';

test.each([
  ['short enough', 12, 'short enough'],
  ['one two three', 9, 'one two…'],
  ['one two three', 7, 'one two…'],
  ['one\n\ntwo', 5, 'one…'],
  ['unbreakable', 5, 'unbre…'],
  ['abc😀def', 4, 'abc…'],
])('excerpt(%j, %i)', (text, maxLength, expected) => {
  expect(excerpt(text, maxLength)).toBe(expected);
});

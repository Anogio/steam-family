/** The start of a text, up to the last whole word that fits, or all of it when it is short. */
export function excerpt(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  const start = text.slice(0, maxLength);
  const wholeWords = /\s/.test(text.charAt(maxLength)) ? start : start.replace(/\s\S*$/, '');
  // Without a space to cut at, an emoji could be cut in half.
  return `${wholeWords.replace(/[\uD800-\uDBFF]$/, '').trimEnd()}…`;
}

// The editor's HTML always starts with a block element; anything else is the
// plain text older surveys hold (and v0 0.0.54 tells them apart the same way).
const RICH_TEXT = /^\s*<(p|h[1-6]|ol|ul|blockquote|div)[\s>]/i

/** Whether a stored description or note is HTML, rather than plain text. */
export const isRichText = (value: string): boolean => RICH_TEXT.test(value)

/** Whether there is nothing to show: an emptied editor still leaves tags. */
export function isBlankRichText(value: string | undefined): boolean {
  if (!value) return true
  const text = isRichText(value) ? value.replace(/<[^>]*>/g, '') : value
  return text.replace(/&nbsp;/g, ' ').trim() === ''
}

/** The HTML to edit: plain text becomes one escaped paragraph per line. */
export function toEditorHtml(value: string | undefined): string {
  if (!value) return ''
  if (isRichText(value)) return value
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .split(/\r?\n/)
    .map((line) => `<p>${line || '<br>'}</p>`)
    .join('')
}

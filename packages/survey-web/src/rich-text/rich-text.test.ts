import { describe, expect, it } from 'vitest'

import { isBlankRichText, isRichText, toEditorHtml } from './rich-text'

describe('rich text strings', () => {
  it.each([
    ['<p>a</p>', true],
    ['  <OL><li>a</li></OL>', true],
    ['<b>a</b>', false],
    ['1 < 2', false],
    ['<pre>a</pre>', false],
  ])('isRichText(%j) is %s', (value, expected) => {
    expect(isRichText(value)).toBe(expected)
  })
  it.each([undefined, '', '  ', '<p><br></p>', '<p>&nbsp;</p>'])(
    '%j is blank',
    (value) => expect(isBlankRichText(value)).toBe(true)
  )
  it('turns plain text into paragraphs, escaped, and leaves HTML alone', () => {
    expect(toEditorHtml('1 < 2 & 3\r\n\nb')).toBe(
      '<p>1 &lt; 2 &amp; 3</p><p><br></p><p>b</p>'
    )
    expect(toEditorHtml('<p>a</p>')).toBe('<p>a</p>')
  })
})

import { describe, expect, it } from 'vitest'

import { sanitizeRichText } from './sanitize'

describe('sanitizeRichText', () => {
  it('keeps Quill’s markup', () => {
    const html =
      '<ol><li data-list="bullet" class="ql-indent-1"><span class="ql-ui"></span>a</li></ol><p class="ql-align-center"><span class="ql-size-large" style="color: red;">b</span></p>'
    expect(sanitizeRichText(html)).toBe(html)
  })
  it('drops scripts, handlers, images, other styles and host classes', () => {
    const out = sanitizeRichText(
      '<p class="fixed ql-align-right" style="position:fixed;color:red" onclick="x()">a<script>1</script><img src=x onerror=alert(1)></p>'
    )
    expect(out).toBe('<p class="ql-align-right" style="color: red;">a</p>')
  })
  it('opens links in a new tab and removes javascript: addresses', () => {
    expect(sanitizeRichText('<p><a href="https://x.test">a</a></p>')).toBe(
      '<p><a href="https://x.test" target="_blank" rel="noopener noreferrer">a</a></p>'
    )
    expect(sanitizeRichText('<p><a href="javascript:alert(1)">a</a></p>')).toBe(
      '<p><a>a</a></p>'
    )
  })
})

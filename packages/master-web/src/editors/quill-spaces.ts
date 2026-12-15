// Quill's clipboard turns all white space but `&nbsp;` into plain spaces,
// merges runs and trims a line's edges, full-width spaces included. It spares
// only the text below a `<pre>`, which it makes a code block. So the spaces to
// keep go through it as characters that are not white space.

const SPACES =
  '\t\v\f \u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff'
// Unicode's noncharacters, which no text holds.
const FIRST_MARK = 0xfdd0
const MARK = /[\ufdd0-\ufdef]/g

const toMark = (space: string) =>
  String.fromCharCode(FIRST_MARK + SPACES.indexOf(space))

// HTML's own white space as a run, or one of the others.
const SPACE = /[ \t\f\r\n]+|[^\S\u00a0]/g

const BLOCK =
  'address, article, aside, blockquote, caption, col, colgroup, dd, div, dl, dt, fieldset, figcaption, figure, footer, form, h1, h2, h3, h4, h5, h6, header, hr, iframe, li, main, nav, ol, p, pre, section, table, tbody, td, tfoot, th, thead, tr, ul'
const isBlock = (node: Node | null) =>
  node instanceof Element && node.matches(BLOCK)

/**
 * The HTML for Quill's clipboard, with the spaces it must keep marked. White
 * space that only lays out the HTML is left for it to drop: a run with a line
 * break, after a block, or alone before one.
 */
export function markSpaces(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const texts = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT)
  while (texts.nextNode()) {
    const text = texts.currentNode as Text
    if (text.parentElement?.closest('pre')) continue
    const { data, previousSibling, nextSibling } = text
    text.data = data.replace(SPACE, (run: string, start: number) => {
      const isLayout =
        /[\r\n]/.test(run) ||
        (/^[ \t\f]/.test(run) &&
          start === 0 &&
          (isBlock(previousSibling) ||
            (run.length === data.length && isBlock(nextSibling))))
      return isLayout ? run : Array.from(run, toMark).join('')
    })
  }
  // Parsing drops a line break that starts a `<pre>`: give it one to drop.
  for (const pre of doc.querySelectorAll('pre')) pre.prepend('\n')
  return doc.documentElement.outerHTML
}

/** Text that came through Quill's clipboard, with its marked spaces back. */
export const unmarkSpaces = (text: string): string =>
  text.replace(MARK, (mark) => SPACES.charAt(mark.charCodeAt(0) - FIRST_MARK))

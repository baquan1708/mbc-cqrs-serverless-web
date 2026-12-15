import createDOMPurify, { type DOMPurify } from 'dompurify'

// What the editor can produce; everything else is dropped.
const ALLOWED_TAGS = [
  'p',
  'div',
  'br',
  'span',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'sub',
  'sup',
  'ol',
  'ul',
  'li',
  'blockquote',
  'a',
]
const ALLOWED_ATTR = ['class', 'style', 'href', 'data-list']

// A host's class or a positioning style could cover the page, so only the
// editor's own classes and text colours are kept.
const ALLOWED_CLASS = /^ql-(ui$|(size|align|indent|direction)-)/

function keepOnlyEditorFormatting(node: Element): void {
  if (!(node instanceof HTMLElement)) return
  const classes = [...node.classList].filter((name) => ALLOWED_CLASS.test(name))
  if (classes.length > 0) node.className = classes.join(' ')
  else node.removeAttribute('class')

  const { color, backgroundColor } = node.style
  node.removeAttribute('style')
  if (color) node.style.color = color
  if (backgroundColor) node.style.backgroundColor = backgroundColor

  if (node.tagName === 'A' && node.hasAttribute('href')) {
    node.setAttribute('target', '_blank')
    node.setAttribute('rel', 'noopener noreferrer')
  }
}

let purify: DOMPurify | undefined

/** Its own DOMPurify, so the hook does not change the one a host may use. */
function getPurify(): DOMPurify {
  if (!purify) {
    purify = createDOMPurify(window)
    purify.addHook('afterSanitizeAttributes', keepOnlyEditorFormatting)
  }
  return purify
}

/** Makes stored rich text safe to render. Browser only: it needs a DOM. */
export function sanitizeRichText(html: string): string {
  return getPurify().sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
  })
}

'use client'

import {
  useAttributes,
  useLibrary,
  useMessages,
} from '@mbc-cqrs-serverless/ui-web'
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react'

import { creatorMessages } from '../creator/i18n/creator-messages'
import { toEditorHtml } from './rich-text'
import { RichTextContent } from './rich-text-content'

const loadQuill = () => import('react-quill-new')

type QuillLibrary = Awaited<ReturnType<typeof loadQuill>>
type ReactQuill = InstanceType<QuillLibrary['default']>
type QuillInstance = ReturnType<ReactQuill['getEditor']>

const MODULES = {
  toolbar: [
    [{ size: ['small', false, 'large', 'huge'] }],
    ['bold', 'italic', 'underline', 'strike'],
    [{ color: [] }, { background: [] }],
    [{ list: 'ordered' }, { list: 'bullet' }],
    [{ align: [] }],
    ['link', 'clean'],
  ],
  // Tab moves the focus on (WCAG 2.1.2): Quill's Tab bindings are off.
  keyboard: {
    bindings: { tab: null, 'remove tab': null, indent: null, outdent: null },
  },
  // Undo stops at the text the editor opened with: loading it is not an edit.
  history: { userOnly: true },
}

// What a description may hold, pasted content included: no images or video.
const FORMATS = [
  'header',
  'size',
  'bold',
  'italic',
  'underline',
  'strike',
  'color',
  'background',
  'list',
  'indent',
  'align',
  'link',
]

const BLOCK = '(?:p|h[1-6]|ol|ul|li|blockquote|div)'
// White space that only lays out the HTML: after a block, or before the first
// one inside a block.
const BETWEEN_BLOCKS = new RegExp(
  `(</${BLOCK}>)\\s+(?=</?${BLOCK}[\\s>]|$)|(<${BLOCK}(?:\\s[^>]*)?>)\\s+(?=<${BLOCK}[\\s>])`,
  'gi'
)

/**
 * The HTML Quill loads. It merges and trims spaces, full-width ones too,
 * except below a `<pre>`; the form shows them all, so an edit must keep them.
 */
const toQuillHtml = (value: string | undefined): string =>
  `<pre>${toEditorHtml(value).replace(BETWEEN_BLOCKS, '$1$2')}</pre>`

/** Shows a value in Quill: not an edit, so silent and not for undo to take back. */
function loadValue(editor: QuillInstance, value: string | undefined) {
  editor.setContents(
    editor.clipboard.convert({ html: toQuillHtml(value) }),
    'silent'
  )
  editor.history.clear()
}

export type RichTextEditorProps = {
  /** HTML, or the plain text of an older survey. */
  value: string | undefined
  /** The author's edits only; an empty string when the editor is emptied. */
  onChange: (value: string) => void
  /** Its accessible name and its placeholder. */
  label: string
  /** Takes focus once it has loaded. */
  autoFocus?: boolean
}

/** Edits a description or note in Quill, which loads when it is first shown. */
export function RichTextEditor({
  value,
  onChange,
  label,
  autoFocus = false,
}: RichTextEditorProps) {
  const library = useLibrary(loadQuill)
  const wrapper = useRef<HTMLDivElement>(null)
  const quill = useRef<ReactQuill>(null)
  // Quill keeps its link box inside `bounds`, which must exist before it does.
  const [bounds, setBounds] = useState<HTMLDivElement | null>(null)
  const focusOnLoad = useRef(autoFocus)

  useEffect(() => {
    if (!quill.current || !focusOnLoad.current) return
    focusOnLoad.current = false
    quill.current.focus()
  }, [library, bounds])

  // Quill's editing area is a div, and its pickers and link box have no
  // names of their own: name them for screen readers. The container tells the
  // editing area from the text shown while Quill loads.
  useAttributes(wrapper, '.ql-container .ql-editor', {
    role: 'textbox',
    'aria-multiline': 'true',
    'aria-label': label,
  })
  const t = useMessages(creatorMessages).richText
  const picker = (name: string) => `.ql-picker.ql-${name} .ql-picker-label`
  useAttributes(wrapper, picker('size'), { 'aria-label': t.size })
  useAttributes(wrapper, picker('color'), { 'aria-label': t.color })
  useAttributes(wrapper, picker('background'), { 'aria-label': t.background })
  useAttributes(wrapper, picker('align'), { 'aria-label': t.align })
  useAttributes(wrapper, '.ql-tooltip input[type="text"]', {
    'aria-label': t.linkUrl,
  })
  useAttributes(wrapper, '.ql-tooltip a.ql-preview', {
    'aria-label': t.openLink,
  })

  const Quill = library?.default
  return (
    <div
      ref={wrapper}
      data-mbc=""
      data-mbc-rich-text="editor"
      // Quill writes the size names with CSS `content`: rich-text.css reads these.
      style={
        {
          '--mbc-rte-size-normal': JSON.stringify(t.sizeNormal),
          '--mbc-rte-size-small': JSON.stringify(t.sizeSmall),
          '--mbc-rte-size-large': JSON.stringify(t.sizeLarge),
          '--mbc-rte-size-huge': JSON.stringify(t.sizeHuge),
        } as CSSProperties
      }
    >
      <div ref={setBounds}>
        {Quill && bounds ? (
          <LoadedQuill
            Quill={Quill}
            quill={quill}
            bounds={bounds}
            value={value}
            onChange={onChange}
            label={label}
          />
        ) : (
          // Not a text box: typing into it would edit the HTML itself.
          <div
            aria-busy="true"
            className="mbc:border-border mbc:min-h-16 mbc:rounded-md mbc:border mbc:px-2.5 mbc:py-2 mbc:text-sm"
          >
            <RichTextContent value={value} />
          </div>
        )}
      </div>
    </div>
  )
}

/**
 * Quill, once it has arrived, with the value in it. A component of its own, so
 * that its effect runs again whenever Quill mounts again (StrictMode, Suspense):
 * each mount makes a new Quill to load.
 */
function LoadedQuill({
  Quill,
  quill,
  bounds,
  value,
  onChange,
  label,
}: Pick<RichTextEditorProps, 'value' | 'onChange' | 'label'> & {
  Quill: QuillLibrary['default']
  // Not RefObject: React 18 and 19 type its `null` differently.
  quill: { readonly current: ReactQuill | null }
  bounds: HTMLElement
}) {
  // The Quill last loaded, and the value it holds: what was loaded, or the
  // author's last edit.
  const held = useRef<{ editor: QuillInstance; value: string | undefined }>(
    undefined
  )

  // Quill is uncontrolled, so a re-render never re-parses the document. Its
  // first value, and one from outside (a reset, an imported JSON), load here:
  // react-quill reloads a `defaultValue` from its own copy, which lost spaces.
  useLayoutEffect(() => {
    const editor = quill.current?.getEditor()
    if (!editor) return
    if (held.current?.editor === editor && held.current.value === value) return
    held.current = { editor, value }
    loadValue(editor, value)
  }, [quill, value])

  return (
    <Quill
      ref={quill}
      theme="snow"
      bounds={bounds}
      modules={MODULES}
      formats={FORMATS}
      placeholder={label}
      // Stored as Quill holds it, like v0: its semantic HTML writes
      // every space as `&nbsp;`.
      useSemanticHTML={false}
      // Quill normalises what it loads; only the author's edits count.
      onChange={(html, _delta, source, editor) => {
        if (source !== 'user') return
        const next = editor.getLength() <= 1 ? '' : html
        if (held.current) held.current.value = next
        onChange(next)
      }}
    />
  )
}

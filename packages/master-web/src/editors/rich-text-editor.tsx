'use client'

import {
  cn,
  useAttributes,
  useLibrary,
  useMessages,
} from '@mbc-cqrs-serverless/ui-web'
import { useLayoutEffect, useRef } from 'react'

import { masterMessages } from '../i18n/master-messages'
import { EditorFallback } from './editor-fallback'
import { markSpaces, unmarkSpaces } from './quill-spaces'
import type { EditorProps } from './types'

const loadQuill = () => import('react-quill-new')

type QuillLibrary = Awaited<ReturnType<typeof loadQuill>>
type ReactQuill = InstanceType<QuillLibrary['default']>
type QuillInstance = ReturnType<ReactQuill['getEditor']>

// v0's palette and toolbar.
const COLORS = [
  '#000000',
  '#ff0000',
  '#ff9900',
  '#ffff00',
  '#008a00',
  '#0066cc',
  '#9933ff',
  '#ffffff',
  '#facccc',
  '#ffebcc',
  '#ffffcc',
  '#cce8cc',
  '#cce0f5',
  '#ebd6ff',
  '#bbbbbb',
  '#f06666',
  '#ffc266',
  '#ffff66',
  '#66b966',
  '#66a3e0',
  '#c285ff',
  '#888888',
  '#a10000',
  '#b26b00',
  '#b2b200',
  '#006100',
  '#0047b2',
  '#6b24b2',
  '#444444',
  '#5c0000',
  '#663d00',
  '#666600',
  '#003700',
  '#002966',
  '#3d1466',
]

const MODULES = {
  toolbar: [
    [{ header: [1, 2, 3, 4, 5, 6, false] }],
    [{ font: [] }],
    [{ size: ['small', false, 'large', 'huge'] }],
    ['bold', 'italic', 'underline', 'strike'],
    [{ color: COLORS }],
    [{ background: COLORS }],
    [{ script: 'sub' }, { script: 'super' }],
    [{ list: 'ordered' }, { list: 'bullet' }, { list: 'check' }],
    [{ indent: '-1' }, { indent: '+1' }],
    [{ align: [] }],
    ['blockquote', 'code-block'],
    ['link', 'image', 'video'],
    ['clean'],
  ],
  // Tab moves the focus on (WCAG 2.1.2): Quill's Tab bindings are off, and
  // the toolbar's buttons indent.
  keyboard: {
    bindings: {
      tab: null,
      'remove tab': null,
      indent: null,
      outdent: null,
      'indent code-block': null,
      'outdent code-block': null,
      'table tab': null,
    },
  },
}

/**
 * Quill's semantic HTML as it is stored: it writes every space as `&nbsp;`,
 * so a lone one becomes a space again (runs keep theirs); it writes a video as
 * a link, so each video is its own element instead; an empty document is ''.
 */
function storedHtml(editor: QuillInstance): string {
  const length = editor.getLength()
  const videos = editor
    .getLines()
    .filter((line) => line.statics.blotName === 'video')
  if (length <= 1 && videos.length === 0) return ''

  const between = (start: number, end: number) =>
    start === end
      ? ''
      : editor
          .getSemanticHTML(start, end - start)
          .replace(/(?<!&nbsp;)&nbsp;(?!&nbsp;)/g, ' ')
  let html = ''
  let start = 0
  for (const video of videos) {
    const index = editor.getIndex(video)
    html += between(start, index) + video.domNode.outerHTML
    start = index + video.length()
  }
  return html + between(start, length)
}

/** Shows stored HTML in Quill: not an edit, so silent and not for undo to take back. */
function loadHtml(editor: QuillInstance, html: string) {
  const { ops } = editor.clipboard.convert({ html: markSpaces(html) })
  editor.setContents(
    ops.map((op) =>
      typeof op.insert === 'string'
        ? { ...op, insert: unmarkSpaces(op.insert) }
        : op
    ),
    'silent'
  )
  editor.history.clear()
}

/** HTML in Quill (react-quill-new), v0's toolbar; read-only without its toolbar when disabled. */
export function RichTextEditor(props: EditorProps) {
  const { value, onChange, onBlur, disabled = false } = props
  const { id, labelId, describedBy, invalid } = props
  const library = useLibrary(loadQuill)
  const wrapper = useRef<HTMLDivElement>(null)

  // Quill's editing area is a div: name it for screen readers.
  useAttributes(wrapper, '.ql-editor', {
    id,
    role: 'textbox',
    'aria-multiline': 'true',
    'aria-labelledby': labelId,
    'aria-describedby': describedBy,
    'aria-invalid': invalid ? 'true' : undefined,
  })

  // Quill's pickers and link box have no names of their own.
  const t = useMessages(masterMessages).editors
  const picker = (name: string) => `.ql-picker.ql-${name} .ql-picker-label`
  useAttributes(wrapper, picker('header'), { 'aria-label': t.heading })
  useAttributes(wrapper, picker('font'), { 'aria-label': t.font })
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

  if (!library) return <EditorFallback {...props} />
  return (
    <div
      ref={wrapper}
      data-mbc-editor="rich-text"
      data-disabled={disabled || undefined}
      className={cn(
        'mbc:bg-background',
        disabled && 'mbc:[&_.ql-toolbar]:hidden'
      )}
    >
      <LoadedQuill
        Quill={library.default}
        value={value}
        onChange={onChange}
        onBlur={onBlur}
        disabled={disabled}
      />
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
  value,
  onChange,
  onBlur,
  disabled,
}: Pick<EditorProps, 'value' | 'onChange' | 'onBlur' | 'disabled'> & {
  Quill: QuillLibrary['default']
}) {
  const quill = useRef<ReactQuill>(null)
  // The Quill last loaded, and the value it holds: what was loaded, or the
  // user's last edit.
  const held = useRef<{ editor: QuillInstance; value: string }>(undefined)

  // Quill is uncontrolled, so a re-render never re-parses the document. Its
  // first value, and one from outside (a reset, an imported JSON), load here:
  // `defaultValue` would lose spaces.
  useLayoutEffect(() => {
    const editor = quill.current?.getEditor()
    if (!editor) return
    if (held.current?.editor === editor && held.current.value === value) return
    held.current = { editor, value }
    loadHtml(editor, value)
  }, [value])

  return (
    <Quill
      ref={quill}
      theme="snow"
      modules={MODULES}
      readOnly={disabled}
      // It reports a change only if its HTML changed, and the semantic HTML
      // has no video's size or alignment.
      useSemanticHTML={false}
      // Quill normalises what it loads; only the user's edits count.
      onChange={(_html, _delta, source) => {
        const editor = quill.current?.getEditor()
        if (source !== 'user' || !editor) return
        const next = storedHtml(editor)
        if (held.current) held.current.value = next
        onChange(next)
      }}
      onBlur={() => onBlur?.()}
    />
  )
}

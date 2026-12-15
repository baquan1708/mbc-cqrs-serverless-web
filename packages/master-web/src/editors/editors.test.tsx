import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import axe from 'axe-core'
import {
  StrictMode,
  Suspense,
  useId,
  useState,
  type ComponentType,
} from 'react'
import { renderToString } from 'react-dom/server'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { V0_DATA, V0_SETTING } from '../../test/fixtures/v0-master'
import { parseMasterData, parseMasterSetting } from '../core/parse'
import type { MasterDataUpdateBody } from '../core/payload'
import { MasterDataEditor } from '../data/master-data-editor'
import type { MasterRouting } from '../routing/routing'
import {
  editorRenderers,
  JsonEditor,
  MarkdownEditor,
  RichTextEditor,
  type EditorProps,
} from './index'
import { BulkImportDialog } from '../bulk/bulk-import-dialog'

/** An editor under a real label and description, holding its own value. */
function Labelled({
  Editor,
  initial,
  onChange = () => {},
  disabled = false,
}: {
  Editor: ComponentType<EditorProps>
  initial: string
  onChange?: (value: string) => void
  disabled?: boolean
}) {
  const [value, setValue] = useState(initial)
  const id = useId()
  return (
    <div>
      <label id={`${id}label`} htmlFor={`${id}control`}>
        本文
      </label>
      <Editor
        value={value}
        onChange={(next) => {
          setValue(next)
          onChange(next)
        }}
        id={`${id}control`}
        labelId={`${id}label`}
        describedBy={`${id}hint`}
        disabled={disabled}
      />
      <p id={`${id}hint`}>※説明</p>
    </div>
  )
}

/**
 * Waits for the library's own element (until then the fallback text box is
 * there). Ask for it labelled: the label is set in an effect after it appears.
 */
const loaded = (selector: string) =>
  waitFor(
    () => {
      const element = document.querySelector<HTMLElement>(selector)
      if (!element) throw new Error(`${selector} has not loaded`)
      return element
    },
    // The editors are large modules; give them time under a full test run.
    { timeout: 5000 }
  )

describe('rich editors', () => {
  it('render a plain text box on the server, and load the editor after mount', async () => {
    const html = renderToString(
      <Labelled Editor={RichTextEditor} initial="<p>甘い</p>" />
    )
    expect(html).toContain('<textarea')
    expect(html).not.toContain('ql-editor')

    render(<Labelled Editor={RichTextEditor} initial="<p>甘い</p>" />)
    await loaded('.ql-editor[aria-labelledby]')
    const editor = screen.getByRole('textbox', { name: '本文' })
    expect(editor).toHaveClass('ql-editor')
    expect(editor).toHaveAccessibleDescription('※説明')
    expect(editor.innerHTML).toBe('<p>甘い</p>')
  })

  it('keep the label when the library rebuilds its element (StrictMode mounts twice)', async () => {
    render(
      <StrictMode>
        <Labelled Editor={RichTextEditor} initial="<p>甘い</p>" />
      </StrictMode>
    )
    await loaded('.ql-editor[aria-labelledby]')
    await new Promise((resolve) => setTimeout(resolve, 50))
    const editors = document.querySelectorAll('.ql-editor')
    expect(editors).toHaveLength(1)
    expect(editors[0]).toHaveAccessibleName('本文')
  })

  it('report only the user’s edits: loading the editor changes nothing', async () => {
    const onChange = vi.fn()
    render(
      <Labelled Editor={RichTextEditor} initial="plain" onChange={onChange} />
    )
    const editor = await loaded('.ql-editor[aria-labelledby]')
    // Quill turned the text into a paragraph without reporting it.
    expect(editor.innerHTML).toBe('<p>plain</p>')
    expect(onChange).not.toHaveBeenCalled()
    await userEvent.click(editor)
    await userEvent.keyboard('X')
    expect(onChange).toHaveBeenLastCalledWith(
      expect.stringMatching(/^<p>.*X.*<\/p>/)
    )
  })

  it('make the rich-text editor read-only, without its toolbar, when disabled', async () => {
    const { container } = render(
      <Labelled Editor={RichTextEditor} initial="<p>甘い</p>" disabled />
    )
    const editor = await loaded('.ql-editor[aria-labelledby]')
    expect(editor).toHaveAttribute('contenteditable', 'false')
    expect(
      container.querySelector('[data-disabled] .ql-toolbar')
    ).not.toBeNull()
  })

  it('edit Markdown in a labelled text box, and preview it when disabled', async () => {
    const onChange = vi.fn()
    const { rerender } = render(
      <Labelled
        Editor={MarkdownEditor}
        initial="# りんご"
        onChange={onChange}
      />
    )
    await loaded('.w-md-editor')
    const area = screen.getByRole('textbox', { name: '本文' })
    expect(area).toHaveAccessibleDescription('※説明')
    await userEvent.type(area, '!')
    expect(onChange).toHaveBeenLastCalledWith('# りんご!')

    rerender(<Labelled Editor={MarkdownEditor} initial="# りんご" disabled />)
    await waitFor(() =>
      expect(screen.queryByRole('textbox', { name: '本文' })).toBeNull()
    )
    // The harness keeps the text typed above.
    expect(screen.getByRole('heading', { name: 'りんご!' })).toBeInTheDocument()
  })

  it('edit JSON in code mode, follow outside changes, and view it when disabled', async () => {
    const onChange = vi.fn()
    const { container } = render(
      <Labelled Editor={JsonEditor} initial='{"a":1}' onChange={onChange} />
    )
    await loaded('textarea.ace_text-input[aria-labelledby]')
    const input = screen.getByRole('textbox', { name: '本文' })
    expect(input).toHaveClass('ace_text-input')
    expect(input).toHaveAccessibleDescription('※説明')
    expect(onChange).not.toHaveBeenCalled()
    input.focus()
    await userEvent.keyboard('X')
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith('X{"a":1}'))
    expect(container.querySelector('.jsoneditor-tree')).toBeNull()
  })

  it('show JSON read-only when disabled', async () => {
    const { container } = render(
      <Labelled Editor={JsonEditor} initial='{"a":1}' disabled />
    )
    await loaded('.jsoneditor-tree')
    expect(container.querySelector('textarea.ace_text-input')).toBeNull()
  })
})

/** An editor between two buttons; "after" also re-renders the page without changing the value. */
function Around({
  Editor,
  initial,
  onChange = () => {},
  disabled = false,
}: {
  Editor: ComponentType<EditorProps>
  initial: string
  onChange?: (value: string) => void
  disabled?: boolean
}) {
  const [value, setValue] = useState(initial)
  const [, setRenders] = useState(0)
  const id = useId()
  return (
    <div>
      <button type="button">before</button>
      <label id={`${id}label`} htmlFor={`${id}control`}>
        本文
      </label>
      <Editor
        value={value}
        onChange={(next) => {
          setValue(next)
          onChange(next)
        }}
        id={`${id}control`}
        labelId={`${id}label`}
        disabled={disabled}
      />
      <button type="button" onClick={() => setRenders((n) => n + 1)}>
        after
      </button>
    </div>
  )
}

describe('safety, stored values and the keyboard', () => {
  it('never renders the stored Markdown’s raw HTML or script links', async () => {
    const attack = [
      '<iframe srcdoc="<script>parent.x=1</script>"></iframe>',
      '<style>body{display:none}</style>',
      '<form action="https://example.com/"><input name="a"></form>',
      '[link](javascript:alert(1))',
    ].join('\n\n')
    const { container } = render(
      <Labelled Editor={MarkdownEditor} initial={attack} disabled />
    )
    await loaded('.wmde-markdown')
    expect(container.querySelector('iframe, style, form')).toBeNull()
    for (const link of container.querySelectorAll('a'))
      expect(link.getAttribute('href') ?? '').not.toMatch(/^javascript:/i)
  })

  it('reports rich text with plain spaces, and an empty editor as empty', async () => {
    const onChange = vi.fn()
    render(
      <Labelled
        Editor={RichTextEditor}
        initial="<p>a b</p>"
        onChange={onChange}
      />
    )
    const editor = await loaded('.ql-editor[aria-labelledby]')
    await userEvent.click(editor)
    await userEvent.keyboard('X')
    const typed = onChange.mock.calls.at(-1)?.[0] as string
    expect(typed).not.toContain('&nbsp;')
    expect(typed).toContain(' b')
    await userEvent.keyboard('{Control>}a{/Control}{Backspace}')
    expect(onChange).toHaveBeenLastCalledWith('')
  })

  it('leaves Quill alone when the page re-renders with the same value', async () => {
    render(<Around Editor={RichTextEditor} initial="<p>a b</p>" />)
    const editor = await loaded('.ql-editor[aria-labelledby]')
    let mutations = 0
    const observer = new MutationObserver((records) => {
      mutations += records.length
    })
    observer.observe(editor, {
      childList: true,
      subtree: true,
      characterData: true,
    })
    for (let i = 0; i < 3; i++)
      await userEvent.click(screen.getByRole('button', { name: 'after' }))
    observer.disconnect()
    expect(mutations).toBe(0)
  })

  it.each([
    ['rich text', RichTextEditor, '.ql-editor[aria-labelledby]', '<p>a</p>'],
    ['Markdown', MarkdownEditor, '.w-md-editor textarea', '# a'],
    ['JSON', JsonEditor, 'textarea.ace_text-input[aria-labelledby]', '{"a":1}'],
  ] as const)(
    'lets Tab and Shift+Tab leave the %s editor',
    async (_name, Editor, selector, initial) => {
      render(<Around Editor={Editor} initial={initial} />)
      const input = await loaded(selector)
      // jsdom has no CSS, so the next stop may be a control the library
      // hides in a browser: check only that the focus moved on, or back.
      const moved = () =>
        input.compareDocumentPosition(document.activeElement ?? input)
      input.focus()
      await userEvent.tab()
      expect(moved() & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      input.focus()
      await userEvent.tab({ shift: true })
      expect(moved() & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy()
    }
  )

  it('switches JsonEditor to read-only code mode when a disabled value is not JSON', async () => {
    const view = render(<JsonValue value='{"a":1}' disabled />)
    await loaded('.jsoneditor-tree')
    view.rerender(<JsonValue value="<p>x</p>" disabled />)
    await loaded('textarea.ace_text-input')
    expect(view.container.querySelector('.jsoneditor-tree')).toBeNull()
    expect(aceValue()).toBe('<p>x</p>')
  })

  it('goes back to the read-only tree when JsonEditor is disabled again', async () => {
    const view = render(<JsonValue value='{"a":1}' disabled={false} />)
    await loaded('textarea.ace_text-input')
    view.rerender(<JsonValue value='{"a":1}' disabled />)
    await loaded('.jsoneditor-tree')
    expect(view.container.querySelector('textarea.ace_text-input')).toBeNull()
  })

  it('shows the stored JSON text exactly when editing starts', async () => {
    const text = '{"a":1,  "b":[1,2]}'
    const view = render(<JsonValue value={text} disabled />)
    await loaded('.jsoneditor-tree')
    view.rerender(<JsonValue value={text} disabled={false} />)
    await loaded('textarea.ace_text-input')
    expect(aceValue()).toBe(text)
  })
})

/** A RichTextEditor with a button that sets its value from outside. */
function Resettable({
  initial,
  next = '<p>reset</p>',
  onChange = () => {},
}: {
  initial: string
  next?: string
  onChange?: (value: string) => void
}) {
  const [value, setValue] = useState(initial)
  return (
    <>
      <RichTextEditor
        value={value}
        onChange={(edited) => {
          setValue(edited)
          onChange(edited)
        }}
        labelId="body"
      />
      <button type="button" onClick={() => setValue(next)}>
        reset
      </button>
    </>
  )
}

/** A video as it is stored, with any attributes Quill writes after its address. */
const video = (src: string, attributes = '', className = 'ql-video') =>
  `<iframe class="${className}" frameborder="0" allowfullscreen="true" src="${src}"${attributes}></iframe>`

describe('RichTextEditor and the stored HTML', () => {
  const ready = () => loaded('.ql-editor[aria-labelledby]')
  const reset = () =>
    userEvent.click(screen.getByRole('button', { name: 'reset' }))
  const undo = () => userEvent.keyboard('{Control>}z{/Control}')

  // Not in jsdom: undo scrolls to the selection, which needs its place, and
  // Quill reads a code block's text with innerText.
  const { getBoundingClientRect } = Range.prototype
  beforeAll(() => {
    Range.prototype.getBoundingClientRect = () => new DOMRect()
    Object.defineProperty(HTMLElement.prototype, 'innerText', {
      configurable: true,
      get(this: HTMLElement) {
        return this.textContent
      },
    })
  })
  afterAll(() => {
    Range.prototype.getBoundingClientRect = getBoundingClientRect
    Reflect.deleteProperty(HTMLElement.prototype, 'innerText')
  })

  it.each([
    [
      'full-width spaces and runs',
      '<p>　字下げ  二つ</p><p>　</p>',
      '<p>　字下げ&nbsp;&nbsp;二つ</p><p>　</p>',
    ],
    [
      'spaces at the edges of a line and of its formats',
      '<p> a  <strong> 太字 </strong></p><h2>b </h2>',
      '<p> a&nbsp;&nbsp;<strong> 太字 </strong></p><h2>b </h2>',
    ],
    [
      'spaces written as entities',
      '<p>&#x3000;a&nbsp;&nbsp;b&ensp;c</p>',
      '<p>　a&nbsp;&nbsp;b\u2002c</p>',
    ],
    ['tabs', '<p>a\tb</p>', '<p>a\tb</p>'],
    [
      'spaces in a list, before its inner list too',
      '<ul><li>　a <ul><li>b  c</li></ul></li></ul>',
      '<ul><li>　a <ul><li>b&nbsp;&nbsp;c</li></ul></li></ul>',
    ],
    [
      'code blocks, beside text',
      '<p>　a</p><pre data-language="plain">\n\n  b\n\n　c  d\n</pre><p>e</p>',
      '<p>　a</p><pre data-language="plain">\n\n  b\n\n　c  d\n</pre><p>e</p>',
    ],
    [
      'a video',
      '<p>a</p><iframe class="ql-video" src="https://example.com/v"></iframe><p>b</p>',
      `<p>a</p>${video('https://example.com/v')}<p>b</p>`,
    ],
    [
      'a video’s size and alignment',
      '<iframe class="ql-video ql-align-center" src="https://example.com/v" height="315" width="560"></iframe><p>b</p>',
      `${video('https://example.com/v', ' height="315" width="560"', 'ql-video ql-align-center')}<p>b</p>`,
    ],
    [
      'videos side by side and at the end, and the address of each',
      `<p>a</p>${video('https://example.com/v?a=1&amp;b=%22')}${video('https://example.com/w')}${video('https://example.com/w')}`,
      `<p>a</p>${video('https://example.com/v?a=1&amp;b=%22')}${video('https://example.com/w')}${video('https://example.com/w')}`,
    ],
    [
      'a link to its own address, beside the video there',
      `<p><a href="https://example.com/v">https://example.com/v</a></p>${video('https://example.com/v')}`,
      `<p><a href="https://example.com/v" rel="noopener noreferrer" target="_blank">https://example.com/v</a></p>${video('https://example.com/v')}`,
    ],
    [
      'spaces, lists and code blocks around a video',
      `<ul><li>\u3000a  b</li><li>c</li></ul>${video('https://example.com/v')}<pre data-language="plain">\n  d\n</pre><p>\u3000e f</p>`,
      `<ul><li>\u3000a&nbsp;&nbsp;b</li><li>c</li></ul>${video('https://example.com/v')}<pre data-language="plain">\n  d\n</pre><p>\u3000e f</p>`,
    ],
  ])(
    'keeps %s through an edit, and through loading it again',
    async (_kind, initial, stored) => {
      const onChange = vi.fn()
      const first = render(<Resettable initial={initial} onChange={onChange} />)
      await userEvent.click(await ready())
      await userEvent.keyboard('X')
      expect(onChange).toHaveBeenLastCalledWith(`<p>X</p>${stored}`)
      first.unmount()

      render(<Resettable initial={stored} onChange={onChange} />)
      await userEvent.click(await ready())
      await userEvent.keyboard('Y')
      expect(onChange).toHaveBeenLastCalledWith(`<p>Y</p>${stored}`)
    }
  )

  it('stores a video inserted from the toolbar as a video', async () => {
    const onChange = vi.fn()
    render(<Resettable initial="<p>a</p>" onChange={onChange} />)
    await userEvent.click(await ready())
    await userEvent.click(document.querySelector('button.ql-video')!)
    const address = document.querySelector('.ql-tooltip input[type="text"]')!
    await userEvent.clear(address)
    await userEvent.type(address, 'https://example.com/v{Enter}')
    expect(onChange.mock.calls.at(-1)?.[0]).toContain(
      video('https://example.com/v')
    )
  })

  it('reports a video’s new alignment, in a field with nothing else', async () => {
    const onChange = vi.fn()
    render(
      <Resettable
        initial={video('https://example.com/v')}
        onChange={onChange}
      />
    )
    await userEvent.click(await ready())
    const align = async (value: string) =>
      userEvent.click(
        document.querySelector(`.ql-align [data-value="${value}"]`)!
      )
    await align('center')
    expect(onChange).toHaveBeenLastCalledWith(
      video('https://example.com/v', '', 'ql-video ql-align-center')
    )
    await align('right')
    expect(onChange).toHaveBeenLastCalledWith(
      video('https://example.com/v', '', 'ql-video ql-align-right')
    )
  })

  it('keeps the spaces of a value set from outside', async () => {
    render(<Resettable initial="<p>a</p>" next="<p>　b  c</p>" />)
    const editor = await ready()
    await reset()
    expect(editor.innerHTML).toBe('<p>　b  c</p>')
  })

  it('keeps the spaces when the library is mounted twice (StrictMode)', async () => {
    render(
      <StrictMode>
        <Resettable initial="<p>　b  c</p>" />
      </StrictMode>
    )
    await ready()
    expect(document.querySelector('.ql-editor')?.innerHTML).toBe(
      '<p>　b  c</p>'
    )
  })

  it('keeps the spaces when Suspense hides the editor and shows it again', async () => {
    let waiting: Promise<void> | undefined
    const Sibling = () => {
      if (waiting) throw waiting
      return null
    }
    const page = () => (
      <Suspense fallback="loading">
        <Resettable initial="<p>　b  c</p>" />
        <Sibling />
      </Suspense>
    )
    const { rerender } = render(page())
    const before = await ready()
    waiting = new Promise(() => {})
    rerender(page())
    expect(screen.getByText('loading')).toBeInTheDocument()
    waiting = undefined
    rerender(page())
    const editor = await ready()
    expect(editor).not.toBe(before)
    expect(editor.innerHTML).toBe('<p>　b  c</p>')
  })

  it('adds no lines or spaces for white space that only lays out the HTML', async () => {
    render(
      <Resettable
        initial={
          '\n<p>\n  a\n  b\n</p> <p>c</p>\n<ul>\n  <li>d</li>\n  <li>e</li> </ul>\n<pre>\nf\n</pre>\n<table> <tbody> <tr> <td>g</td> </tr> </tbody> </table>\n'
        }
      />
    )
    const editor = await ready()
    expect(
      [...editor.querySelectorAll('p, li, .ql-code-block, td')].map(
        (line) => line.textContent
      )
    ).toEqual(['a b', 'c', 'd', 'e', 'f', 'g'])
  })

  it('loads a code block as it was, its blank first line and indent too', async () => {
    render(<Resettable initial={'<pre>\n\n  a\n　b  c\n</pre><p>d</p>'} />)
    const editor = await ready()
    expect(
      [...editor.querySelectorAll('.ql-code-block')].map(
        (line) => line.textContent
      )
    ).toEqual(['', '  a', '　b  c'])
    expect(editor.lastElementChild?.outerHTML).toBe('<p>d</p>')
  })

  it('undoes the user’s edits, never the text it opened with', async () => {
    const onChange = vi.fn()
    render(<Resettable initial="<p>stored</p>" onChange={onChange} />)
    const editor = await ready()
    await userEvent.click(editor)
    await undo()
    expect(onChange).not.toHaveBeenCalled()
    await userEvent.keyboard('X')
    expect(editor.innerHTML).toBe('<p>X</p><p>stored</p>')
    await undo()
    await undo()
    expect(editor.innerHTML).toBe('<p>stored</p>')
    expect(onChange).toHaveBeenLastCalledWith('<p>stored</p>')
  })

  it('cannot undo past a value set from outside', async () => {
    const onChange = vi.fn()
    render(<Resettable initial="<p>a</p>" onChange={onChange} />)
    const editor = await ready()
    await userEvent.click(editor)
    await userEvent.keyboard('X')
    await reset()
    onChange.mockClear()
    await userEvent.click(editor)
    await undo()
    expect(editor.innerHTML).toBe('<p>reset</p>')
    expect(onChange).not.toHaveBeenCalled()
  })
})

/** A JsonEditor whose value the test sets from outside. */
function JsonValue({ value, disabled }: { value: string; disabled: boolean }) {
  return <JsonEditor value={value} onChange={() => {}} disabled={disabled} />
}

/** The text in Ace's document (jsdom does not draw Ace's text layer). */
describe('JsonEditor in the JSON dialogs', () => {
  it('edits the bulk import JSON, labelled as the dialog’s text box was', async () => {
    render(
      <BulkImportDialog
        screen="settings"
        onImport={async () => {}}
        jsonEditor={JsonEditor}
      />
    )
    await userEvent.click(screen.getByRole('button', { name: 'JSONエディタ' }))
    const input = await loaded('textarea.ace_text-input[aria-labelledby]')
    expect(input).toHaveAccessibleName('JSON')
    expect(JSON.parse(aceValue() ?? '[]')[0]).toMatchObject({
      code: expect.any(String),
    })
  })
})

function aceValue() {
  const element = document.querySelector('.ace_editor') as
    (Element & { env?: { editor?: { getValue(): string } } }) | null
  return element?.env?.editor?.getValue()
}

describe('JsonEditor with text that is not JSON', () => {
  it('shows it in code mode, read-only, when disabled, instead of failing', async () => {
    const onChange = vi.fn()
    const { container } = render(
      <Labelled
        Editor={JsonEditor}
        initial="{ not json"
        onChange={onChange}
        disabled
      />
    )
    const input = await loaded('textarea.ace_text-input[aria-labelledby]')
    expect(container.querySelector('.jsoneditor-tree')).toBeNull()
    input.focus()
    await userEvent.keyboard('X')
    await new Promise((resolve) => setTimeout(resolve, 400))
    expect(onChange).not.toHaveBeenCalled()
  })
})

describe('the libraries’ own controls', () => {
  // Names only: jsdom has no layout for the contrast rules.
  const NAME_RULES = [
    'button-name',
    'link-name',
    'label',
    'svg-img-alt',
    'aria-command-name',
    'role-img-alt',
  ]
  const violations = async () =>
    (await axe.run(document.body, { runOnly: NAME_RULES })).violations.map(
      (v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`
    )

  it('name every control of the rich-text toolbar and its link box', async () => {
    render(<Labelled Editor={RichTextEditor} initial="<p>a</p>" />)
    await loaded('.ql-toolbar')
    await waitFor(async () => expect(await violations()).toEqual([]))
    expect(screen.getByRole('button', { name: '見出し' })).toBeInTheDocument()
  })

  it('name every control of the Markdown editor and its preview', async () => {
    render(<Labelled Editor={MarkdownEditor} initial="# りんご" />)
    await loaded('.w-md-editor')
    await waitFor(async () => expect(await violations()).toEqual([]))
  })
})

describe('editorRenderers', () => {
  const routing: MasterRouting = { href: () => '#', navigate: () => {} }

  it('plug into the data editor; untouched fields save unchanged', async () => {
    const setting = parseMasterSetting(V0_SETTING)
    const data = parseMasterData(V0_DATA)
    if (!setting.success || !data.success) throw new Error('fixture')
    const onSave = vi.fn(async (_body: unknown) => {})
    render(
      <MasterDataEditor
        mode="edit"
        setting={setting.data}
        data={data.data}
        routing={routing}
        components={editorRenderers}
        onSave={onSave}
      />
    )
    expect(Object.keys(editorRenderers).sort()).toEqual([
      'json',
      'text-html',
      'text-markdown',
    ])
    await loaded('.ql-editor[aria-labelledby]')
    await userEvent.click(screen.getByRole('button', { name: '編集' }))
    const price = screen.getByRole('textbox', { name: '価格' })
    await userEvent.clear(price)
    await userEvent.type(price, '1300')
    await userEvent.click(screen.getByRole('button', { name: '登録' }))
    const body = onSave.mock.calls.at(-1)?.[0] as MasterDataUpdateBody
    expect(body.attributes).toMatchObject({
      price: '1300',
      body: '<p>甘い</p>',
      notes: '# りんご',
      spec: { size: 'L' },
    })
  })
})

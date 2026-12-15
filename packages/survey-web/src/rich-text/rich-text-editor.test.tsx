import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode, Suspense, useState } from 'react'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { RichTextEditor } from './rich-text-editor'

function Harness({
  initial,
  next = '<p>reset</p>',
  onChange,
  autoFocus,
}: {
  initial?: string
  /** What the reset button sets. */
  next?: string
  onChange: (value: string) => void
  autoFocus?: boolean
}) {
  const [value, setValue] = useState(initial)
  return (
    <>
      <RichTextEditor
        label="説明文"
        value={value}
        autoFocus={autoFocus}
        onChange={(edited) => {
          setValue(edited)
          onChange(edited)
        }}
      />
      <button onClick={() => setValue(next)}>reset</button>
    </>
  )
}
const loaded = () =>
  screen.findByRole('textbox', { name: '説明文' }, { timeout: 5000 })

/** The editor that stays: React may mount the library twice, each time anew. */
const settled = async () => {
  await loaded()
  await act(() => new Promise((resolve) => setTimeout(resolve, 100)))
  return loaded()
}

const undo = () => userEvent.keyboard('{Control>}z{/Control}')

// Undo scrolls to the selection, which jsdom cannot measure.
const { getBoundingClientRect } = Range.prototype
beforeAll(() => {
  Range.prototype.getBoundingClientRect = () => new DOMRect()
})
afterAll(() => {
  Range.prototype.getBoundingClientRect = getBoundingClientRect
})

describe('RichTextEditor', () => {
  it('shows old plain text literally, and reports nothing until the author edits', async () => {
    const onChange = vi.fn()
    render(<Harness initial={'1 < 2\nnext'} onChange={onChange} />)
    const editor = await loaded()
    expect(editor.innerHTML).toBe('<p>1 &lt; 2</p><p>next</p>')
    expect(onChange).not.toHaveBeenCalled()
    await userEvent.click(editor)
    await userEvent.keyboard('X')
    expect(onChange).toHaveBeenLastCalledWith(
      '<p>X</p><p>1 &lt; 2</p><p>next</p>'
    )
  })

  it('reports Quill’s own list markup, as v0 stores it', async () => {
    const onChange = vi.fn()
    render(
      <Harness
        initial='<ol><li data-list="bullet">a b</li></ol>'
        onChange={onChange}
      />
    )
    await userEvent.click(await loaded())
    await userEvent.keyboard('X')
    expect(onChange).toHaveBeenLastCalledWith(
      '<p>X</p><ol><li data-list="bullet"><span class="ql-ui" contenteditable="false"></span>a b</li></ol>'
    )
  })

  it.each([
    [
      'plain text',
      '　全角  二つ\n\tタブ ',
      '<p>X</p><p>　全角  二つ</p><p>\tタブ </p>',
    ],
    [
      'HTML',
      '<p>　字下げ  <strong> 太字 </strong></p><p>　</p>',
      '<p>X</p><p>　字下げ  <strong> 太字 </strong></p><p>　</p>',
    ],
  ])('keeps the spaces of %s through an edit', async (_kind, initial, next) => {
    const onChange = vi.fn()
    render(<Harness initial={initial} onChange={onChange} />)
    await userEvent.click(await loaded())
    await userEvent.keyboard('X')
    expect(onChange).toHaveBeenLastCalledWith(next)
  })

  it('keeps the spaces of a value set from outside', async () => {
    const onChange = vi.fn()
    render(
      <Harness initial="<p>a</p>" next="<p>　b  c</p>" onChange={onChange} />
    )
    const editor = await loaded()
    await userEvent.click(screen.getByRole('button', { name: 'reset' }))
    expect(editor.innerHTML).toBe('<p>　b  c</p>')
  })

  it('keeps the spaces when the library is mounted twice (StrictMode)', async () => {
    const onChange = vi.fn()
    render(
      <StrictMode>
        <Harness initial="<p>　字下げ  二つ</p>" onChange={onChange} />
      </StrictMode>
    )
    const editor = await settled()
    expect(editor.innerHTML).toBe('<p>　字下げ  二つ</p>')
    expect(onChange).not.toHaveBeenCalled()
    await userEvent.click(editor)
    await userEvent.keyboard('X')
    expect(onChange).toHaveBeenLastCalledWith('<p>X</p><p>　字下げ  二つ</p>')
  })

  it('keeps the author’s edits and spaces when Suspense hides the editor and shows it again', async () => {
    let waiting: Promise<void> | undefined
    const Sibling = () => {
      if (waiting) throw waiting
      return null
    }
    const page = () => (
      <Suspense fallback="loading">
        <Harness initial="<p>　字下げ  二つ</p>" onChange={() => {}} />
        <Sibling />
      </Suspense>
    )
    const { rerender } = render(page())
    const before = await settled()
    await userEvent.click(before)
    await userEvent.keyboard('X')
    waiting = new Promise(() => {})
    rerender(page())
    expect(screen.getByText('loading')).toBeInTheDocument()
    waiting = undefined
    rerender(page())
    const editor = await settled()
    expect(editor).not.toBe(before)
    expect(editor.innerHTML).toBe('<p>X</p><p>　字下げ  二つ</p>')
  })

  it('adds no lines for the line breaks between blocks of HTML', async () => {
    render(
      <Harness
        initial={
          '<p>a</p>\n<ol>\n  <li data-list="bullet">b</li>\n  <li data-list="bullet">c</li>\n</ol> <p>d</p>\n'
        }
        onChange={() => {}}
      />
    )
    const editor = await loaded()
    expect(
      [...editor.querySelectorAll('p, li')].map((line) => line.textContent)
    ).toEqual(['a', 'b', 'c', 'd'])
  })

  it('undoes the author’s edits, never the text it opened with', async () => {
    const onChange = vi.fn()
    render(<Harness initial="<p>stored</p>" onChange={onChange} />)
    const editor = await loaded()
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
    render(<Harness initial="<p>a</p>" onChange={onChange} />)
    const editor = await loaded()
    await userEvent.click(editor)
    await userEvent.keyboard('X')
    await userEvent.click(screen.getByRole('button', { name: 'reset' }))
    onChange.mockClear()
    await userEvent.click(editor)
    await undo()
    expect(editor.innerHTML).toBe('<p>reset</p>')
    expect(onChange).not.toHaveBeenCalled()
  })

  it('reports an emptied editor as an empty string', async () => {
    const onChange = vi.fn()
    render(<Harness initial="" onChange={onChange} />)
    const editor = await loaded()
    await userEvent.click(editor)
    await userEvent.keyboard('X')
    expect(onChange).toHaveBeenCalled()
    act(() => {
      editor.innerHTML = '<p><br></p>'
    })
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith(''))
  })

  it('follows a value set from outside, without reporting it', async () => {
    const onChange = vi.fn()
    render(<Harness initial="<p>a</p>" onChange={onChange} />)
    const editor = await loaded()
    await userEvent.click(screen.getByRole('button', { name: 'reset' }))
    expect(editor.innerHTML).toBe('<p>reset</p>')
    expect(onChange).not.toHaveBeenCalled()
  })

  it('names its controls in the survey’s language', async () => {
    const { container } = render(<Harness initial="" onChange={() => {}} />)
    await loaded()
    expect(screen.getByRole('button', { name: '文字サイズ' })).toBeVisible()
    for (const name of [
      '文字色',
      '背景色',
      '配置',
      'リンクURL',
      'リンクを開く',
    ])
      expect(container.querySelector(`[aria-label="${name}"]`)).not.toBeNull()
    expect(
      container
        .querySelector<HTMLElement>('[data-mbc-rich-text="editor"]')
        ?.style.getPropertyValue('--mbc-rte-size-huge')
    ).toBe('"特大"')
  })

  it('shows the text, not its tags, until the editor has loaded', async () => {
    const { container } = render(
      <Harness initial="<p>a <strong>b</strong></p>" onChange={() => {}} />
    )
    expect(container.querySelector('[aria-busy="true"]')).toHaveTextContent(
      'a b'
    )
    expect(screen.queryByRole('textbox')).toBeNull()
    await loaded()
    expect(container.querySelector('[aria-busy="true"]')).toBeNull()
  })

  it('takes focus once loaded when asked, also when mounted twice', async () => {
    render(
      <StrictMode>
        <Harness initial="" autoFocus onChange={() => {}} />
      </StrictMode>
    )
    await waitFor(
      () => expect(document.querySelector('.ql-editor')).toHaveFocus(),
      { timeout: 5000 }
    )
    expect(document.querySelectorAll('.ql-editor')).toHaveLength(1)
  })
})

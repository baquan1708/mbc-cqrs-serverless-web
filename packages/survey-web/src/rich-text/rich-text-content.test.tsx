import { render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { RichTextContent } from './rich-text-content'

describe('RichTextContent', () => {
  it('shows plain text literally, with its line breaks', () => {
    render(<RichTextContent value={'1 < 2\nnext'} data-testid="c" />)
    expect(screen.getByTestId('c').textContent).toBe('1 < 2\nnext')
    expect(screen.getByTestId('c')).toHaveClass('mbc:whitespace-pre-wrap')
  })
  it('shows sanitized HTML inside its own scope', () => {
    render(<RichTextContent value="<p>a <strong>b</strong></p>" id="d" />)
    const strong = screen.getByText('b')
    expect(strong.tagName).toBe('STRONG')
    expect(strong.closest('[data-mbc-rich-text="content"]')?.id).toBe('d')
  })
  it('renders nothing for blank HTML', () => {
    const { container } = render(<RichTextContent value="<p><br></p>" />)
    expect(container).toBeEmptyDOMElement()
  })
  it('renders HTML on the server without a DOM to sanitize with, and no tags as text', () => {
    expect(renderToString(<RichTextContent value="<p>a</p>" />)).not.toContain(
      '&lt;p'
    )
  })
})

'use client'

import { RichTextContent } from '../rich-text/rich-text-content'

/** An option's note, below its label. Nothing when there is no text in it. */
export function OptionNote({ id, note }: { id?: string; note?: string }) {
  return (
    <RichTextContent
      id={id}
      value={note}
      className="mbc:text-muted-foreground mbc:mt-1 mbc:text-xs mbc:font-normal mbc:leading-normal"
    />
  )
}

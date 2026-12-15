'use client'

import { forwardRef, useMemo, type HTMLAttributes } from 'react'

import { cn, useHydrated } from '@mbc-cqrs-serverless/ui-web'

import { isBlankRichText, isRichText } from './rich-text'
import { sanitizeRichText } from './sanitize'

export type RichTextContentProps = Omit<
  HTMLAttributes<HTMLDivElement>,
  'children'
> & {
  /** A question's `description` or `descriptionBottom`, or an option's `note`. */
  value?: string
}

/**
 * Shows a stored description or note: HTML sanitized, plain text as it is,
 * nothing when blank. HTML appears once hydrated, as sanitizing needs a DOM.
 */
export const RichTextContent = forwardRef<HTMLDivElement, RichTextContentProps>(
  function RichTextContent({ value, className, ...props }, ref) {
    const hydrated = useHydrated()
    const html = useMemo(
      () =>
        hydrated && value && isRichText(value) ? sanitizeRichText(value) : '',
      [hydrated, value]
    )
    if (!value || isBlankRichText(value)) return null
    if (!isRichText(value))
      return (
        <div
          ref={ref}
          className={cn('mbc:whitespace-pre-wrap', className)}
          {...props}
        >
          {value}
        </div>
      )
    return (
      <div
        ref={ref}
        className={className}
        {...props}
        data-mbc=""
        data-mbc-rich-text="content"
      >
        {/* Quill's stylesheet applies its formats below these two classes. */}
        <div className="ql-snow">
          <div
            className="ql-editor"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        </div>
      </div>
    )
  }
)

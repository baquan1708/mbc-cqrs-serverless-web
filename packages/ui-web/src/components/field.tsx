'use client'

import { Slot } from '@radix-ui/react-slot'
import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useState,
  type AriaAttributes,
  type HTMLAttributes,
  type ReactNode,
  type ForwardRefExoticComponent,
  type RefAttributes,
} from 'react'

import { cn } from '../lib/cn'
import { Label, type LabelProps } from './label'

type FieldContextValue = {
  controlId: string
  labelId: string
  errorId: string
  invalid: boolean
  descriptionIds: readonly string[]
  hasError: boolean
  /** Links a description to the control; returns its removal. */
  addDescription: (id: string) => () => void
  setHasError: (value: boolean) => void
}

const FieldContext = createContext<FieldContextValue | null>(null)

export type FieldProps = HTMLAttributes<HTMLDivElement> & { invalid?: boolean }

export const Field = forwardRef<HTMLDivElement, FieldProps>(function Field(
  { className, invalid = false, ...props },
  ref
) {
  const id = useId()
  const [descriptionIds, setDescriptionIds] = useState<readonly string[]>([])
  const [hasError, setHasError] = useState(false)
  const addDescription = useCallback((added: string) => {
    setDescriptionIds((ids) => [...ids, added])
    return () => setDescriptionIds((ids) => ids.filter((x) => x !== added))
  }, [])
  const value = useMemo<FieldContextValue>(
    () => ({
      controlId: `${id}-control`,
      labelId: `${id}-label`,
      errorId: `${id}-error`,
      invalid,
      descriptionIds,
      hasError,
      addDescription,
      setHasError,
    }),
    [id, invalid, descriptionIds, hasError, addDescription]
  )
  return (
    <FieldContext.Provider value={value}>
      <div
        ref={ref}
        data-mbc=""
        data-slot="field"
        data-invalid={invalid || undefined}
        className={cn('mbc:grid mbc:gap-2', className)}
        {...props}
      />
    </FieldContext.Provider>
  )
})

/**
 * Controls below a group control (an "Other" input inside a RadioGroup, the
 * checkboxes inside a FieldGroup) must not claim the field's ids again.
 */
export function FieldReset({ children }: { children?: ReactNode }) {
  return <FieldContext.Provider value={null}>{children}</FieldContext.Provider>
}

export type FieldControlProps = {
  id?: string
  'aria-describedby'?: string
  'aria-labelledby'?: string
  'aria-invalid'?: AriaAttributes['aria-invalid']
}

export function useFieldControl<P extends FieldControlProps>(
  props: P,
  options: { group?: boolean } = {}
): P {
  const field = useContext(FieldContext)
  if (!field) return props

  const describedBy =
    [
      props['aria-describedby'],
      ...field.descriptionIds,
      field.hasError ? field.errorId : undefined,
    ]
      .filter(Boolean)
      .join(' ') || undefined

  return {
    ...props,
    id: props.id ?? field.controlId,
    'aria-describedby': describedBy,
    'aria-invalid': props['aria-invalid'] ?? (field.invalid || undefined),
    ...(options.group
      ? { 'aria-labelledby': props['aria-labelledby'] ?? field.labelId }
      : {}),
  }
}

// Annotated: an inferred type would reference @radix-ui/react-label, which
// packages wrapping FieldLabel cannot name in their own declarations.
export const FieldLabel: ForwardRefExoticComponent<
  LabelProps & RefAttributes<HTMLLabelElement>
> = forwardRef<HTMLLabelElement, LabelProps>(function FieldLabel(props, ref) {
  const field = useContext(FieldContext)
  return (
    <Label
      ref={ref}
      id={field?.labelId}
      {...props}
      htmlFor={props.htmlFor ?? field?.controlId}
    />
  )
})

function hasContent(children: ReactNode): boolean {
  return (
    children !== undefined &&
    children !== null &&
    children !== false &&
    children !== ''
  )
}

/** A field may have several: each one is linked to the control. */
export const FieldDescription = forwardRef<
  HTMLParagraphElement,
  HTMLAttributes<HTMLParagraphElement> & {
    /** Renders the child element instead of a `<p>`, e.g. for block content. */
    asChild?: boolean
  }
>(function FieldDescription({ className, asChild = false, ...props }, ref) {
  const addDescription = useContext(FieldContext)?.addDescription
  const ownId = useId()
  const id = props.id ?? (addDescription ? `${ownId}-description` : undefined)
  useEffect(
    () => (addDescription && id ? addDescription(id) : undefined),
    [addDescription, id]
  )
  const Comp = asChild ? Slot : 'p'
  return (
    <Comp
      ref={ref}
      data-slot="field-description"
      className={cn(
        'mbc:text-sm mbc:font-normal mbc:text-[#475467]',
        className
      )}
      {...props}
      id={id}
    />
  )
})

export const FieldError = forwardRef<
  HTMLParagraphElement,
  HTMLAttributes<HTMLParagraphElement>
>(function FieldError({ className, children, ...props }, ref) {
  const field = useContext(FieldContext)
  const visible = hasContent(children)
  const setHasError = field?.setHasError
  useEffect(() => {
    if (!setHasError || !visible) return
    setHasError(true)
    return () => setHasError(false)
  }, [setHasError, visible])
  if (!visible) return null
  return (
    <p
      ref={ref}
      id={field?.errorId}
      data-slot="field-error"
      className={cn(
        'mbc:text-destructive mbc:dark:text-red-400 mbc:text-sm',
        className
      )}
      {...props}
    >
      {children}
    </p>
  )
})

/** A labelled set of controls (e.g. checkboxes) that share one Field. */
export const FieldGroup = forwardRef<
  HTMLDivElement,
  HTMLAttributes<HTMLDivElement> & FieldControlProps
>(function FieldGroup({ children, ...rest }, ref) {
  const props = useFieldControl(rest, { group: true })
  return (
    <div ref={ref} role="group" data-mbc="" data-slot="field-group" {...props}>
      <FieldReset>{children}</FieldReset>
    </div>
  )
})

const FOCUSABLE =
  'input:not([disabled]), textarea:not([disabled]), button:not([disabled]), [role="radio"]:not([disabled]), [tabindex]:not([tabindex="-1"])'

/** Brings the first invalid question inside `root` to the top and focuses its control. */
export function focusFirstInvalid(root: HTMLElement | null): void {
  const card = root?.querySelector<HTMLElement>(
    '[data-question-id][data-invalid]'
  )
  if (!card) return
  const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  // jsdom, where a host's tests run, does not have it.
  card.scrollIntoView?.({ behavior: calm ? 'auto' : 'smooth', block: 'start' })
  const invalid = card.querySelector<HTMLElement>('[aria-invalid="true"]')
  const target =
    invalid && invalid.matches(FOCUSABLE)
      ? invalid
      : card.querySelector<HTMLElement>(FOCUSABLE)
  target?.focus({ preventScroll: true })
}

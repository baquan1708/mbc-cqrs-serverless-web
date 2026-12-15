'use client'

import type {
  DraggableAttributes,
  DraggableSyntheticListeners,
} from '@dnd-kit/core'
import {
  Button,
  cn,
  Label,
  Separator,
  Switch,
  Textarea,
  useMessages,
} from '@mbc-cqrs-serverless/ui-web'
import { Copy, GripHorizontal, Lock, Trash2 } from 'lucide-react'
import {
  memo,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type RefObject,
} from 'react'

import { isBlankRichText } from '../../rich-text/rich-text'
import { RichTextContent } from '../../rich-text/rich-text-content'
import { RichTextEditor } from '../../rich-text/rich-text-editor'
import type { SurveyQuestion } from '../../schema/survey-schema'
import { IssueList, useCreatorUi, useItemIssues } from '../creator-ui'
import { creatorMessages } from '../i18n/creator-messages'
import { sectionHeaders } from '../state/items'
import { canDelete, canDrag, canDuplicate, canEdit } from '../state/locks'
import { useCreatorSelector, useCreatorStore } from '../state/store'
import { ChoiceCountEditor } from './choice-validation'
import { OptionsEditor } from './options-editor'
import { QuestionMenu } from './question-menu'
import { QuestionPreview } from './question-preview'
import {
  DateEditor,
  LinearScaleEditor,
  RatingEditor,
  TimeEditor,
} from './scale-editors'
import { LongTextEditor, ShortTextEditor } from './text-validation'
import { TypeSelect } from './type-options'

export type DragHandleProps = {
  attributes: DraggableAttributes
  listeners: DraggableSyntheticListeners
  setActivatorNodeRef: (element: HTMLElement | null) => void
}

const HANDLE =
  'mbc:cursor-grab mbc:touch-none mbc:rounded-sm mbc:outline-none mbc:focus-visible:ring-2 mbc:focus-visible:ring-ring'

function Handle({
  handle: { attributes, listeners, setActivatorNodeRef },
  label,
  className,
}: {
  handle: DragHandleProps
  label: string
  className: string
}) {
  return (
    <button
      type="button"
      ref={setActivatorNodeRef}
      {...attributes}
      {...listeners}
      aria-label={label}
      className={cn(HANDLE, className)}
    >
      <GripHorizontal
        aria-hidden
        className="mbc:text-muted-foreground mbc:h-5 mbc:w-5"
      />
    </button>
  )
}

function KindEditor({
  question,
  set,
  showBranching,
}: {
  question: SurveyQuestion
  set: (next: SurveyQuestion) => void
  showBranching: boolean
}) {
  const items = useCreatorSelector((state) => state.survey.items)
  const { errors } = useItemIssues(question.id)
  const showValueErrors =
    errors.includes('optionValue') || errors.includes('optionValueEmpty')
  const sections = useMemo(
    () => sectionHeaders(items).map(({ id, title }) => ({ id, title })),
    [items]
  )
  switch (question.type) {
    case 'short-text':
      return <ShortTextEditor question={question} onChange={set} />
    case 'long-text':
      return <LongTextEditor question={question} onChange={set} />
    case 'single-choice':
    case 'dropdown':
      return (
        <OptionsEditor
          question={question}
          onChange={set}
          showBranching={showBranching}
          sections={sections}
          showValueErrors={showValueErrors}
        />
      )
    case 'multiple-choice':
      return (
        <>
          <OptionsEditor
            question={question}
            onChange={set}
            showBranching={false}
            sections={sections}
            showValueErrors={showValueErrors}
          />
          <ChoiceCountEditor question={question} onChange={set} />
        </>
      )
    case 'linear-scale':
      return <LinearScaleEditor question={question} onChange={set} />
    case 'rating':
      return <RatingEditor question={question} onChange={set} />
    case 'date':
      return <DateEditor question={question} />
    case 'time':
      return <TimeEditor question={question} />
  }
}

/** Grows a one-row textarea with its text where CSS `field-sizing` cannot. */
function useAutoHeight(
  ref: RefObject<HTMLTextAreaElement | null>,
  text: string
) {
  useEffect(() => {
    const field = ref.current
    if (!field || globalThis.CSS?.supports?.('field-sizing: content')) return
    field.style.height = 'auto'
    const borders = field.offsetHeight - field.clientHeight
    field.style.height = `${field.scrollHeight + borders}px`
  }, [ref, text])
}

function RequiredSwitch({ question }: { question: SurveyQuestion }) {
  const t = useMessages(creatorMessages)
  const { dispatch } = useCreatorStore()
  const switchId = useId()
  return (
    <div className="mbc:flex mbc:items-center mbc:gap-2">
      <Label
        htmlFor={switchId}
        className="mbc:cursor-pointer mbc:text-sm mbc:font-medium"
      >
        {t.question.required}
      </Label>
      <Switch
        id={switchId}
        checked={question.validation?.required === true}
        onCheckedChange={(required) =>
          dispatch({ type: 'setRequired', id: question.id, required })
        }
      />
    </div>
  )
}

type FieldLink = {
  /** aria-describedby for the main field when the card has issues. */
  describedBy: string | undefined
  invalid: boolean
}

function QuestionEditor({
  question,
  handle,
  duplicable,
  deletable,
  link,
}: {
  question: SurveyQuestion
  handle?: DragHandleProps
  duplicable: boolean
  deletable: boolean
  link: FieldLink
}) {
  const t = useMessages(creatorMessages)
  const store = useCreatorStore()
  const { dispatch } = store
  const ui = useCreatorUi()
  const labelRef = useRef<HTMLTextAreaElement>(null)
  useAutoHeight(labelRef, question.label)
  const [showDescription, setShowDescription] = useState(
    () => !isBlankRichText(question.description)
  )
  const [showDescriptionBottom, setShowDescriptionBottom] = useState(
    () => !isBlankRichText(question.descriptionBottom)
  )
  const [showBranching, setShowBranching] = useState(
    () =>
      'options' in question &&
      question.options.some(
        (option) => 'nextSectionId' in option && option.nextSectionId
      )
  )
  const { id } = question
  const set = (next: SurveyQuestion) =>
    dispatch({ type: 'updateItem', id, update: () => next })

  useEffect(() => {
    if (ui.takeFocus(id)) labelRef.current?.focus()
  }, [ui, id])

  return (
    <div className="mbc:p-6">
      <div className="mbc:flex mbc:justify-center mbc:pb-4">
        {handle && (
          <Handle
            handle={handle}
            label={t.question.dragHandle}
            className="mbc:flex"
          />
        )}
      </div>
      <div className="mbc:flex mbc:items-start mbc:gap-4">
        <Textarea
          ref={labelRef}
          rows={1}
          data-focus-target=""
          aria-describedby={link.describedBy}
          aria-invalid={link.invalid || undefined}
          placeholder={t.question.placeholder}
          aria-label={t.question.placeholder}
          className="mbc:min-h-12 mbc:w-full mbc:grow mbc:resize-none mbc:overflow-hidden mbc:rounded-none mbc:border-0 mbc:border-b mbc:px-1 mbc:py-2 mbc:text-lg mbc:font-semibold mbc:shadow-none mbc:focus-visible:ring-0 mbc:md:text-lg"
          value={question.label}
          onChange={(event) => set({ ...question, label: event.target.value })}
        />
        <TypeSelect
          value={question.type}
          onChange={(kind) =>
            dispatch({
              type: 'changeType',
              id,
              kind,
              optionLabel: t.options.placeholder({ n: 1 }),
            })
          }
        />
      </div>
      <div className="mbc:mt-4 mbc:flex mbc:flex-col mbc:gap-2">
        {showDescription && (
          <RichTextEditor
            label={t.question.descriptionPlaceholder}
            value={question.description}
            onChange={(description) => set({ ...question, description })}
          />
        )}
        <KindEditor
          question={question}
          set={set}
          showBranching={showBranching}
        />
        {showDescriptionBottom && (
          <RichTextEditor
            label={t.question.descriptionBottom}
            value={question.descriptionBottom}
            onChange={(descriptionBottom) =>
              set({ ...question, descriptionBottom })
            }
          />
        )}
      </div>
      <Separator className="mbc:my-4" />
      <div className="mbc:flex mbc:items-center mbc:justify-end mbc:gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          title={t.question.duplicate}
          aria-label={t.question.duplicate}
          disabled={!duplicable}
          onClick={() => {
            dispatch({ type: 'duplicate', id, copySuffix: '' })
            ui.focusCard(store.getState().selectedId)
          }}
        >
          <Copy aria-hidden className="mbc:h-4 mbc:w-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="mbc:hover:bg-destructive/10 mbc:hover:text-destructive"
          title={t.question.delete}
          aria-label={t.question.delete}
          disabled={!deletable}
          onClick={() => {
            dispatch({ type: 'remove', id })
            ui.focusCard(store.getState().selectedId)
          }}
        >
          <Trash2 aria-hidden className="mbc:h-4 mbc:w-4" />
        </Button>
        <Separator orientation="vertical" className="mbc:h-6" />
        <RequiredSwitch question={question} />
        <QuestionMenu
          question={question}
          set={set}
          showDescription={showDescription}
          onShowDescription={setShowDescription}
          showDescriptionBottom={showDescriptionBottom}
          onShowDescriptionBottom={setShowDescriptionBottom}
          showBranching={showBranching}
          onShowBranching={setShowBranching}
        />
      </div>
    </div>
  )
}

function QuestionView({
  question,
  handle,
  onSelect,
  link,
  showRequired,
}: {
  question: SurveyQuestion
  handle?: DragHandleProps
  onSelect: (fromKeyboard: boolean) => void
  link: FieldLink
  showRequired: boolean
}) {
  const t = useMessages(creatorMessages)
  return (
    <div className="mbc:group mbc:relative mbc:cursor-pointer mbc:p-6">
      {handle && (
        <Handle
          handle={handle}
          label={t.question.dragHandle}
          className="mbc:absolute mbc:left-1/2 mbc:top-3 mbc:flex mbc:-translate-x-1/2 mbc:justify-center mbc:opacity-0 mbc:transition-opacity mbc:group-hover:opacity-100 mbc:focus-visible:opacity-100"
        />
      )}
      <div className="mbc:flex mbc:flex-col mbc:gap-2">
        <p className="mbc:flex mbc:items-center mbc:gap-2 mbc:font-semibold">
          <button
            type="button"
            data-focus-target=""
            aria-describedby={link.describedBy}
            className="mbc:whitespace-pre-line mbc:rounded-sm mbc:text-left mbc:outline-none mbc:focus-visible:ring-2 mbc:focus-visible:ring-ring"
            onClick={(event) => onSelect(event.detail === 0)}
          >
            {question.label || t.question.newQuestion}
          </button>
          {question.locked && (
            <Lock
              role="img"
              aria-label={t.question.locked}
              className="mbc:text-muted-foreground mbc:h-4 mbc:w-4"
            />
          )}
        </p>
        <RichTextContent
          value={question.description}
          className="mbc:text-muted-foreground mbc:text-sm"
        />
        <div className="mbc:pt-2">
          <QuestionPreview question={question} />
        </div>
        <RichTextContent
          value={question.descriptionBottom}
          className="mbc:text-muted-foreground mbc:text-sm"
        />
      </div>
      {showRequired && (
        <div className="mbc:mt-4 mbc:flex mbc:items-center mbc:justify-end mbc:gap-2 mbc:border-t mbc:border-border mbc:pt-4">
          <RequiredSwitch question={question} />
        </div>
      )}
    </div>
  )
}

function QuestionCardImpl({
  id,
  handle,
  enableChangeLockedRequired = false,
}: {
  id: string
  handle?: DragHandleProps
  enableChangeLockedRequired?: boolean
}) {
  const { dispatch } = useCreatorStore()
  const ui = useCreatorUi()
  const issuesId = useId()
  const issues = useItemIssues(id)
  const item = useCreatorSelector((state) =>
    state.survey.items.find((entry) => entry.id === id)
  )
  const selected = useCreatorSelector((state) => state.selectedId === id)
  const flags = useCreatorSelector((state) => {
    const items = state.survey.items
    const index = items.findIndex((entry) => entry.id === id)
    return [canEdit, canDuplicate, canDelete, canDrag]
      .map((can) => (can(items, index) ? '1' : '0'))
      .join('')
  })
  if (!item || item.type === 'section-header') return null
  const [editable, duplicable, deletable, draggable] = [0, 1, 2, 3].map(
    (index) => flags[index] === '1'
  ) as [boolean, boolean, boolean, boolean]
  const editing = selected && editable
  const visibleHandle = draggable ? handle : undefined
  const link: FieldLink = {
    describedBy:
      issues.errors.length + issues.warnings.length > 0 ? issuesId : undefined,
    invalid: issues.errors.length > 0,
  }

  const select = (fromKeyboard = false) => {
    if (fromKeyboard) ui.requestFocus(id)
    dispatch({ type: 'select', id })
  }
  // Portalled menus bubble React events here; only clicks inside the card select it.
  const onClick = (event: MouseEvent<HTMLDivElement>) => {
    if (!selected && event.currentTarget.contains(event.target as Node))
      select()
  }

  return (
    <div
      ref={ui.cardRef(id)}
      data-creator-card=""
      onClick={onClick}
      className={cn(
        'mbc:rounded-lg mbc:border mbc:transition-all',
        selected
          ? 'mbc:border-primary mbc:bg-card mbc:shadow-lg'
          : 'mbc:hover:bg-muted/50 mbc:border-transparent mbc:bg-white mbc:dark:bg-card'
      )}
    >
      {editing ? (
        <QuestionEditor
          question={item}
          handle={visibleHandle}
          duplicable={duplicable}
          deletable={deletable}
          link={link}
        />
      ) : (
        <QuestionView
          question={item}
          handle={visibleHandle}
          onSelect={(fromKeyboard) => select(fromKeyboard)}
          link={link}
          showRequired={
            selected && item.locked === true && enableChangeLockedRequired
          }
        />
      )}
      <IssueList id={id} domId={issuesId} />
    </div>
  )
}

export const QuestionCard = memo(QuestionCardImpl)

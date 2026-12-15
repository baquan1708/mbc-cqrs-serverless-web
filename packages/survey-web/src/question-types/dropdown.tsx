'use client'

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  useMessages,
} from '@mbc-cqrs-serverless/ui-web'

import { surveyMessages } from '../i18n/survey-messages'
import type { DropdownQuestion } from '../schema/survey-schema'
import { OptionNote } from './option-note'
import type { QuestionRendererProps } from './types'
import { useShuffled } from './use-shuffled'

export function DropdownRenderer({
  question,
  value,
  onChange,
  onBlur,
  disabled,
}: QuestionRendererProps<DropdownQuestion>) {
  const t = useMessages(surveyMessages)
  const options = useShuffled(
    question.options,
    question.validation?.shuffleOptions === true
  )
  const selected = typeof value === 'string' && value ? value : undefined
  return (
    <Select
      value={selected}
      onValueChange={(next) => onChange(next)}
      disabled={disabled}
    >
      <SelectTrigger onBlur={onBlur}>
        <SelectValue placeholder={t.form.selectPlaceholder}>
          {/* Without children it repeats the whole item, its note included. */}
          {question.options.find((option) => option.value === selected)?.label}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem
            key={option.value}
            value={option.value}
            textValue={option.label}
          >
            <div>
              {option.label}
              <OptionNote note={option.note} />
            </div>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

import postcss, { type AtRule } from 'postcss'

export const QUILL_CSS = 'react-quill-new/dist/quill.snow.css'
export const QUILL_MARKER = 'ql-'

/** The element rich text is shown or edited in; its library's CSS stays below it. */
export const RICH_TEXT_SCOPE = '[data-mbc-rich-text]'

const GLOBAL_SELECTOR = /(^|[\s>+~(,])(:root|html|body)(?![\w-])/
const KEYFRAMES = /keyframes$/

function isKeyframe(node: { parent?: unknown }): boolean {
  const parent = node.parent as AtRule | undefined
  return parent?.type === 'atrule' && KEYFRAMES.test(parent.name)
}

/** Puts every selector below `scope`, so the rules reach nothing else. */
export function scopeTo(css: string, scope: string): string {
  const root = postcss.parse(css)
  root.walkRules((rule) => {
    if (isKeyframe(rule)) return
    rule.selectors = rule.selectors.map((selector) => `${scope} ${selector}`)
  })
  return root.toString()
}

/**
 * Keeps only selectors that contain the library's `marker` and none of
 * `:root`, `html` or `body`; drops at-rules left empty and keyframes no kept
 * rule uses, and the library's source map comment (its .map is not shipped).
 * `rewriteUrl` gives the new address of a file the CSS points at.
 */
export function scopeEditorCss(
  css: string,
  marker: string,
  rewriteUrl?: (url: string) => string
): string {
  const root = postcss.parse(css)
  root.walkComments((comment) => {
    if (/^[#@]\s*sourceMappingURL=/.test(comment.text)) comment.remove()
  })
  root.walkRules((rule) => {
    if (isKeyframe(rule)) return
    const kept = rule.selectors.filter(
      (selector) => selector.includes(marker) && !GLOBAL_SELECTOR.test(selector)
    )
    if (kept.length === 0) rule.remove()
    else rule.selectors = kept
  })

  const used = new Set<string>()
  root.walkDecls(/^(-\w+-)?animation(-name)?$/, (decl) => {
    for (const word of decl.value.split(/[\s,]+/)) used.add(word)
  })
  root.walkAtRules(KEYFRAMES, (atRule) => {
    if (!used.has(atRule.params.trim())) atRule.remove()
  })

  // Emptied blocks may sit inside other blocks: repeat until none is left.
  for (let removed = true; removed;) {
    removed = false
    root.walkAtRules((atRule) => {
      if (atRule.nodes && atRule.nodes.length === 0) {
        atRule.remove()
        removed = true
      }
    })
  }

  if (rewriteUrl)
    root.walkDecls((decl) => {
      decl.value = decl.value.replace(
        /url\((['"]?)([^'")]+)\1\)/g,
        (match, _quote: string, url: string) =>
          url.startsWith('data:') ? match : `url("${rewriteUrl(url)}")`
      )
    })
  return root.toString()
}

export const NOTICES = 'THIRD_PARTY_NOTICES.txt'

/** A work a stylesheet copies from, with its licence files. */
export type NoticeWork = {
  name: string
  /** The package that depends on it, when it is not a direct dependency. */
  via?: string
  part: string
  files: readonly string[]
}

/** Quill's snow theme, and the package it comes from, as used in `sheet`. */
export const quillWorks = (sheet: string): readonly NoticeWork[] => [
  {
    name: 'quill',
    via: 'react-quill-new',
    part: `Quill's snow theme in ${sheet}`,
    files: ['LICENSE'],
  },
  {
    name: 'react-quill-new',
    part: 'quill.snow.css as react-quill-new ships it',
    files: ['LICENSE'],
  },
]

/** A package's directory, also when its `exports` do not list package.json. */
function packageDir(from: NodeJS.Require, name: string): string {
  for (let dir = dirname(from.resolve(name)); ; dir = dirname(dir)) {
    const manifest = join(dir, 'package.json')
    if (
      existsSync(manifest) &&
      (JSON.parse(readFileSync(manifest, 'utf8')) as { name?: string }).name ===
        name
    )
      return dir
    if (dirname(dir) === dir) throw new Error(`${name}: package.json not found`)
  }
}

/**
 * The licences of what `subject` redistributes: `works` read from their
 * packages, then `others` as [title, where it is used, text].
 */
export function thirdPartyNotices(
  resolveFrom: NodeJS.Require,
  subject: string,
  works: readonly NoticeWork[],
  others: readonly (readonly [string, string, string])[] = []
): string {
  const rule = '='.repeat(72)
  const section = (title: string, used: string, text: string) =>
    [rule, title, used, rule, '', text].join('\n')
  const sections = works.map((work) => {
    const from = work.via
      ? createRequire(join(packageDir(resolveFrom, work.via), 'package.json'))
      : resolveFrom
    const dir = packageDir(from, work.name)
    const { version, license } = JSON.parse(
      readFileSync(join(dir, 'package.json'), 'utf8')
    ) as { version: string; license: string }
    return section(
      `${work.name} ${version} (${license})`,
      `Used in: ${work.part}`,
      work.files
        .map((file) => readFileSync(join(dir, file), 'utf8').trim())
        .join('\n\n')
    )
  })
  return [
    `Third-party notices for ${subject}.`,
    'They contain parts of the works below, under their own licences.',
    '',
    [...sections, ...others.map((other) => section(...other))].join('\n\n'),
    '',
  ].join('\n')
}

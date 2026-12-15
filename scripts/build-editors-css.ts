import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { prefixKeyframes } from './build-css.ts'
import {
  NOTICES,
  QUILL_CSS,
  QUILL_MARKER,
  quillWorks,
  scopeEditorCss,
  scopeTo,
  thirdPartyNotices,
  type NoticeWork,
} from './third-party-css.ts'

/**
 * A library stylesheet, the class fragment every kept selector must contain,
 * and the element its rules stay inside, if any.
 */
export type EditorStylesheet = { file: string; marker: string; scope?: string }

/**
 * The stylesheets `editors.css` is built from. `@uiw/react-md-editor` is not
 * here: its JavaScript imports its own CSS, which is already scoped.
 */
export const EDITOR_STYLESHEETS: readonly EditorStylesheet[] = [
  // survey-web's rich text uses Quill's classes too, and its rules may be in a
  // layer, which these would beat.
  {
    file: QUILL_CSS,
    marker: QUILL_MARKER,
    scope: '[data-mbc-editor="rich-text"]',
  },
  // Unscoped: its dialogs open outside the editor.
  { file: 'jsoneditor/dist/jsoneditor.css', marker: 'jsoneditor' },
]

const ASSETS = 'editors-assets'

/** The works editors.css and its assets copy from, with their licence files. */
const NOTICE_WORKS: readonly NoticeWork[] = [
  {
    name: 'jsoneditor',
    part: 'jsoneditor.css in editors.css, and editors-assets/jsoneditor-icons.svg',
    files: ['NOTICE', 'LICENSE'],
  },
  ...quillWorks('editors.css'),
]

const SELECTR = [
  'Selectr (MIT)',
  "Used in: Selectr's styles inside jsoneditor.css, from the copy jsoneditor bundles",
  'Selectr, https://github.com/Mobius1/Selectr, released under the MIT license.',
] as const

function main(): void {
  const resolveFrom = createRequire(resolve('package.json'))
  mkdirSync(`dist/${ASSETS}`, { recursive: true })
  const parts = EDITOR_STYLESHEETS.map(({ file, marker, scope }) => {
    const path = resolveFrom.resolve(file)
    // Files the CSS points at (jsoneditor's icon sprite) are copied next to
    // editors.css; the host's bundler emits them like any CSS asset.
    const css = scopeEditorCss(readFileSync(path, 'utf8'), marker, (url) => {
      const name = basename(url)
      copyFileSync(resolve(dirname(path), url), `dist/${ASSETS}/${name}`)
      return `./${ASSETS}/${name}`
    })
    return scope ? scopeTo(css, scope) : css
  })
  writeFileSync(
    `dist/${ASSETS}/${NOTICES}`,
    thirdPartyNotices(
      resolveFrom,
      "@mbc-cqrs-serverless/master-web's editors.css and editors-assets/",
      NOTICE_WORKS,
      [SELECTR]
    )
  )
  writeFileSync(
    'dist/editors.css',
    `/* Rich editors' styles for @mbc-cqrs-serverless/master-web/editors: ${EDITOR_STYLESHEETS.map((sheet) => sheet.file).join(', ')}, scoped to their own classes. Licences: ./${ASSETS}/${NOTICES} */\n${prefixKeyframes(parts.join('\n'), 'mbc-', { undefinedUses: true })}`
  )
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main()
}

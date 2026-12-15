import { SurveyForm, type Survey } from '@mbc-cqrs-serverless/survey-web'
import { useState } from 'react'

const SAMPLE: Survey = {
  title: '顧客満足度調査 2026',
  description:
    'とても長い説明文がどのように折り返されるかを確認するためのサンプルです。所要時間は約3分です。',
  items: [
    { id: 's1', type: 'section-header', title: '基本情報' },
    {
      id: 'name',
      type: 'short-text',
      label: 'お名前',
      validation: { required: true },
    },
    {
      id: 'mail',
      type: 'short-text',
      label: 'メールアドレス',
      validation: { custom: { type: 'text', rule: 'is_email' } },
    },
    {
      id: 'bio',
      type: 'long-text',
      label: '自己紹介',
      description:
        '<p><strong>200文字以内</strong>で、次の点を書いてください。</p><ol><li data-list="bullet"><span class="ql-ui"></span>お仕事</li><li data-list="bullet"><span class="ql-ui"></span><span style="color: rgb(230, 0, 0);">ご趣味</span></li></ol>',
      descriptionBottom:
        '<p class="ql-align-right"><span class="ql-size-small">詳しくは<a href="https://example.com">こちら</a></span></p>',
      validation: { custom: { type: 'length', rule: 'max', value: 200 } },
    },
    {
      id: 'route',
      type: 'single-choice',
      label: '通勤手段',
      options: [
        { value: 'car', label: '車', nextSectionId: 's2' },
        {
          value: 'train',
          label: '電車',
          note: '<p>地下鉄・<strong>モノレール</strong>を含みます</p>',
        },
        { value: 'other', label: 'その他', isOther: true },
      ],
      validation: { required: true, shuffleOptions: true },
    },
    { id: 's2', type: 'section-header', title: '評価' },
    {
      id: 'tools',
      type: 'multiple-choice',
      label: '利用したツール',
      options: [
        { value: 'a', label: 'A' },
        { value: 'b', label: 'B', note: '1行目の補足\n2行目の補足' },
        { value: 'other', label: 'その他', isOther: true },
      ],
      validation: { custom: { rule: 'max', value: 2 } },
    },
    {
      id: 'plan',
      type: 'dropdown',
      label: 'プラン',
      options: [
        { value: 'free', label: '無料' },
        { value: 'pro', label: 'プロ', note: '<p>月額1,000円</p>' },
      ],
    },
    {
      id: 'nps',
      type: 'linear-scale',
      label: 'おすすめ度',
      min: 0,
      max: 10,
      minLabel: '低い',
      maxLabel: '高い',
    },
    { id: 'stars', type: 'rating', label: '満足度', levels: 5, symbol: 'star' },
    {
      id: 'when',
      type: 'date',
      label: '来店日時',
      includeTime: true,
      includeYear: true,
    },
    { id: 'stay', type: 'time', label: '滞在時間', answerType: 'duration' },
  ],
}

export function SurveyFormPage() {
  const [result, setResult] = useState<unknown>(null)
  return (
    <div style={{ padding: 16 }}>
      <SurveyForm
        schema={SAMPLE}
        onSubmit={(answers, meta) => setResult({ answers, meta })}
      />
      {result !== null && (
        <pre
          style={{ maxWidth: 768, margin: '0 auto', whiteSpace: 'pre-wrap' }}
        >
          {JSON.stringify(result, null, 2)}
        </pre>
      )}
    </div>
  )
}

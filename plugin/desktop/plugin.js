/**
 * AI Usage Strip — Hermes Desktop status-bar chip for AI provider usage and quotas.
 *
 * Footer: one compact unit per configured provider: a mark, a 20px bar made
 * of two aligned rows of 2px squares, and the USED percentage for the 5-hour
 * window (100% means the limit is spent; red at 80% or more). Click opens a
 * popover with the 5h, 7D, 30D and Fable windows, reset countdowns and a
 * refresh button.
 *
 * Scope: the sweep reads model.options from every local profile route, not
 * just the profile the chat is focused on, because a subscription login can
 * live in another profile. The popover names the profile that supplied the
 * reading.
 *
 * Reading rules: a window's number is only ever printed from that window. A
 * weekly wall never fills the 5-hour slot; a benched login shows 100% used on
 * both rows with its reset, never a fabricated split. Missing data stays
 * missing.
 *
 * Data: Hermes' own gateway RPC (the model picker's usage cache). No network
 * calls of its own, no credentials, no files. The only local write is the
 * provider visibility preference (hiddenFromChip) in plugin storage.
 */
import { atom, cn, haptic, host, Popover, PopoverContent, PopoverTrigger, useQuery, useValue } from '@hermes/plugin-sdk'
import { jsx, jsxs } from 'react/jsx-runtime'

const ID = 'ai-usage-strip'
const POLL_MS = 90_000
const WARN_INK = 'var(--ui-red)'
const FABLE_INK = 'var(--ui-orange, #D97757)'
const DEAD_AT = 99.5
// The subscription provider labels a model-scoped cap "<Model> week" and leaves
// scope at its "account" default, so the label is the only reliable marker.
const MODEL_LABEL_RE = /fable|opus|sonnet|mythos|haiku/i
const SESSION_RE = /session|5\s*h/i
const DAY_RE = /today|daily|24\s*h|^day$/i
const WEEK_RE = /week|7\s*d|weekly/i
const MONTH_RE = /monthly|month|30\s*d/i
const isModelWindow = w => !!w && (w.scope === 'model' || MODEL_LABEL_RE.test(String(w.label || '')))
const fableOf = windows =>
  (windows || []).find(w => /fable/i.test(String(w.label || '')) && typeof w.used_percent === 'number') || null
const monthOf = windows =>
  (windows || []).find(
    w =>
      !isModelWindow(w) &&
      MONTH_RE.test(String(w.label || '')) &&
      typeof w.used_percent === 'number'
  ) || null
const CLAUDE = {
  name: 'Claude',
  slugs: ['anthropic', 'claude-subscription-directsdk-experimental', 'claude-subscription'],
  mark:
    'M17.3041 3.541h-3.6718l6.696 16.918H24Zm-10.6082 0L0 20.459h3.7442l1.3693-3.5527h7.0052l1.3693 3.5528h3.7442L10.5363 3.5409Zm-.3712 10.2232 2.2914-5.9456 2.2914 5.9456Z'
}

const CODEX = {
  name: 'Codex',
  slugs: ['openai-codex'],
  mark:
    'M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z'
}

const COMMANDCODE = {
  name: 'CommandCode',
  slugs: ['commandcode'],
  ink: 'var(--ui-text-primary)',
  viewBox: '18 18 101 101',
  mark:
    'm93.6604 26.1784c-8.982 0-16.2887 7.3067-16.2887 16.2888v6.9809h-18.6158v-6.9809c0-8.9821-7.3067-16.2888-16.2887-16.2888-8.9821 0-16.2888 7.3067-16.2888 16.2888s7.3067 16.2887 16.2888 16.2887h6.9809v18.6158h-6.9809c-8.9821 0-16.2888 7.3067-16.2888 16.2888 0 8.9825 7.3067 16.2885 16.2888 16.2885 8.982 0 16.2887-7.306 16.2887-16.2885v-6.981h18.6158v6.981c0 8.9825 7.3067 16.2885 16.2887 16.2885 8.9826 0 16.2886-7.306 16.2886-16.2885 0-8.9821-7.306-16.2888-16.2886-16.2888h-6.9809v-18.6158h6.9809c8.9826 0 16.2886-7.3066 16.2886-16.2887s-7.306-16.2888-16.2886-16.2888zm-6.9809 23.2697v-6.9809c0-3.8628 3.1182-6.9809 6.9809-6.9809 3.8628 0 6.9806 3.1181 6.9806 6.9809 0 3.8627-3.1178 6.9809-6.9806 6.9809zm-44.2123 0c-3.8628 0-6.9809-3.1182-6.9809-6.9809 0-3.8628 3.1181-6.9809 6.9809-6.9809 3.8627 0 6.9809 3.1181 6.9809 6.9809v6.9809zm16.2887 27.9236v-18.6158h18.6158v18.6158zm34.9045 23.2693c-3.8627 0-6.9809-3.1178-6.9809-6.9805v-6.981h6.9809c3.8628 0 6.9806 3.1182 6.9806 6.981 0 3.8627-3.1178 6.9805-6.9806 6.9805zm-51.1932 0c-3.8628 0-6.9809-3.1178-6.9809-6.9805 0-3.8628 3.1181-6.981 6.9809-6.981h6.9809v6.981c0 3.8627-3.1182 6.9805-6.9809 6.9805z'
}

// Provider table. To add a provider, append an entry here with its display
// name, the model.options provider slug(s), and an SVG mark (24x24 viewBox)
// or a short glyph. The gateway must expose usage windows for it; see README.
const NOUS = {
  name: 'Nous',
  slugs: ['nous', 'nous-portal', 'nousresearch'],
  // Official Nous Research icon (portrait mark), monochrome vector from the
  // nous-research icon set. fill-rule=evenodd preserves the negative-space
  // details; fill=currentColor keeps it the same ink as the other marks.
  mark: 'M136 320.9c3.2-1 7.1.5 9.3 3.6q1 1.5 1.2 3.4-.1.6-1 1.3-4.6-3.6-8.9-7.3-.4-.4-.6-1m61.5-85.6c4.8-.8 9.7-1.5 14.7-1.2a14 14 0 0 1 3.7.6l15 5.6q1 .6 1.8 1.4l-.3.7-6.5-2.3q-4.1-1.6-7.8-2.4c-6.3-1.3-6.3-1.2-7.3-.4L225 241l20.6 10.5c1 .5 2.2 1.4 2.6 2.4q1 2.1 3 1.8 2.3-.2 5.3-.7l-1 2.2c1.3 2 3.6.5 5.4 1.6-1.8 3.2-6.2 2.2-8.3 5l1.5 1.8-3 2.2c0 2.6-1 4.2-7.7 6l.7 2.2-5 1 1.8 3.1h-6.2l-.2 3.5-6.1-.7-1.3 3q-1-.1-1.8-.5c-1.7-1-3.2-1.4-5 .1-.4.5-1.5.4-2.2.2q-1-.4-1.8-1c-2.7 2.4-2.7 2.4-5.2 0-1.4 1.2-3 1.9-4.6.3-1.6.7-3.1-.5-4.5-.3-1.7.2-2.4-.9-3.3-1.8l-3.3.9c-.3-6-4.8-4.8-8.5-5.1.2-1.8 1.3-2.3 2.4-2.4a12 12 0 0 1 4 .6c4 1.2 8 3 12.4 3.4 5 .6 10.1.8 15-.3a31 31 0 0 0 17.7-9.2q1.7-2.2 2.9-4.8.9-1.6-.5-3a35 35 0 0 0-9.5-5.4c.6 3-.8 4.6-3 5.6v.7c2 2.9 2.2 4-.1 6.7a35 35 0 0 1-5.4 5.3 12 12 0 0 1-16-1.3l-3.4-3.8c-2-2.7-1.9-2.7-.8-5.9-4.1-2-3.2-5.6-2.6-9.1q.4-1.7 1.2-4-1.5.3-2.2.7a22 22 0 0 0-7.9 9q-.1.6-.5 1.1c-.3.4-.8 1-1.1.9q-.8-.3-1.2-1.1l-.3-1.4h-3.2l1.3-4.3-1-1.3 2.8-7q-2 .9-3.1 1.2t-2.4 0q-.2-1.3.1-2.3c3.8-5.5 7.7-10.7 14.9-11.9M189 269.7c0-1 0-1.9 1-1.5.4.1.8 1.1.7 1.6q-.6 1.4-1.6-.1zM287 .2q8.6-.4 17 0a164 164 0 0 1 48.3 8.4q17.5 5 33.9 12.8a183 183 0 0 1 73.7 66q10.9 17.6 18.5 37c5.5 13.9 11.1 27.8 15.6 42 5 16.4 8.2 33.2 11.4 50q3.4 19 7.3 37.8c3.8 18 8.2 36 12.3 54q7 30.4 15.8 60.4 3.7 13.3 7 26.8 4.3 16.3 6.4 33c.7 7 1.6 14 1.8 21a189 189 0 0 1-.4 22c-1 10.3-2.5 20.4-5.7 30.3a125 125 0 0 1-22.9 41.2l-3.2 3.9.4.6 3.2-1.7a71 71 0 0 0 13.3-12.3q14.9-17.3 24.4-38.2a90 90 0 0 0 8-43 71 71 0 0 0-7.4-30.3l-.8-3q1.8 1 2.6 1.7c2.6 3.3 5.5 6.5 7.8 10a78 78 0 0 1 12.2 41 94 94 0 0 1-11.8 49.2 97 97 0 0 1-38.1 37.7q-7.3 4-14.9 7.7c-4 2-6.2 5.3-8 9.1a13 13 0 0 0-.8 10.2 9 9 0 0 1 .3 3.4c0 2-1.9 3.9-3.5 4-1.3.2-3-1-3.7-2.8a30 30 0 0 1-1.5-5.8c-1-7.9-3.9-15-7.7-21.8a98 98 0 0 0-18.2-22.7 53 53 0 0 0-22.5-13.1 102 102 0 0 0-17.3-3.3c-1.9-.2-3.7-1-5.5.2q6.8 2.1 13.5 4.5a111 111 0 0 1 29.5 18.2 93 93 0 0 1 19.8 22.1c2.5 3.9 4.7 7.9 5.7 12.4l1.7 9.4q.6 2.3-1.3 3.6c-1.2.8-3.1.9-4.1-.2a11 11 0 0 1-2-3.5c-.8-1.9-1-4-2-5.7a183 183 0 0 0-35.5-41.6 37 37 0 0 0-13.5-8 69 69 0 0 0-28.7-3.9l-16 1.3a40 40 0 0 0-18.4 7 129 129 0 0 0-20.9 18Q350 570 338.3 583.6c-3.4 3.8-6.6 8-7.9 13.2l-.3 1.3a2.4 2.4 0 0 1-2.2 1.9H320c-1.1 0-2-1.2-1.8-2.3q.8-4.2 1.8-8.2a73 73 0 0 1 9.1-22.9c.7-1 1-2.2 2.7-2l.2 1.2.7 2a97 97 0 0 1 24.9-28.4c7-5.1 14.6-9.4 22.2-13.8a5 5 0 0 0-2.4 0q-6 1.5-12.1 3.4a104 104 0 0 0-27.8 14.1c-3.7 2.5-7.4 4.8-10.3 8.3a183 183 0 0 0-26.8 44.2l-1 3a2 2 0 0 1-1.8 1.4h-12.3c-1 0-1.6-1.3-1-2q4.6-5.4 9.5-10.4c6.9-7 14.5-13.3 19.4-22.1q1.1-1.8 2.4-3.4c6-8.3 13.5-15.2 20.4-22.5q3.2-3.2 6.5-6l2-2.2-.4-.6-3.4 1-2.6 1.3q-9.2 5.5-18.5 10.8c-10.2 5.8-20.7 11-30.3 17.8-7 5-14.7 9-22.2 13.3l-2 .7c-.4-3.4 3.6-5 2.7-8.4q-1.3.4-2.1 1-4.3 3.5-8.2 7.4-5.4 5.9-10.7 12.2l-9.3 10.7a4 4 0 0 1-2.8 1.4h-28.2l.4-1c.7-2.3 2.1-4.3 2-7q-3.4-.9-5.2 1.9l-3.4 5.4q-.4.6-1 .7H197q-.8-.1-.4-1l5.2-6.6-.3-.6q-.6 0-1.1.3l-13.2 6.9a9 9 0 0 1-4.2 1h-65.4c-.6 0-1-.9-.5-1.3a75 75 0 0 0 14-15.1 117 117 0 0 0 16.6-40.8q.2-.6-.1-2.2-1.4 1.6-1.9 2.5a49 49 0 0 1-8.3 10.3 38 38 0 0 1-24.6 11.6 46 46 0 0 1-21.8-3 33 33 0 0 1-19.6-27c-.6-4.3-.4-4.3-4.6-5.5a88 88 0 0 1-30-14.5 57 57 0 0 1-20.2-28.2 89 89 0 0 1-4-31.2l.6-2.5q1.1.9 1.2 1.7l2.4 11.5a48 48 0 0 0 13 23 57 57 0 0 0 22.7 13.3c9 3 18 3.4 26.7-.4a47 47 0 0 0 15.6-11.3 67 67 0 0 0 16.2-30.6q.2-1.3.1-2.7l-.7.2-2.3 3.8A67 67 0 0 1 78 490a40 40 0 0 1-27.7 4A40 40 0 0 1 26 478a50 50 0 0 1-9.2-23.1 73 73 0 0 1 .5-22.2c1.3-11 11.7-29.2 18.6-31.7l-1.3 4c-1.1 2.9-2.5 5.6-3.3 8.6a48 48 0 0 0-1.2 20.5q1 8 5 15a24 24 0 0 0 15.6 11.6c2.7.6 5.6.4 8.4.5a14 14 0 0 0 9.7-3.3q6-4.9 9.1-12a121 121 0 0 0 7.7-29.5q2-11.1 3.4-22.3 1.4-10.5 2.6-21.2l1.8-17.4 2-17 1.6-17.1.9-10.5 1-10.4 1.5-18.7c.2-2.1-.5-3.3-2.2-4.5A62 62 0 0 1 86 267q-3.7-4.1-7-8.6c-1-1-1.5-2.4-3-3a52 52 0 0 0 7 15q2.3 3.4 4.8 6.6c1.6 2.2 4.6 2.9 5.9 5.7l-1.5.1-5.5-1.4a68 68 0 0 1-32.2-20.5 72 72 0 0 1-17.8-43 130 130 0 0 1 .4-26.5 166 166 0 0 1 11.2-43.7 343 343 0 0 1 13.2-27.5q7.8-14.7 19.1-27a245 245 0 0 1 43.2-36.1q27-18.4 56.9-30.8c13-5.5 26-10.4 39.6-13.8C236.7 8.1 253 4 269.8 2Q278.5.7 287 .2m-46 570.5q-2.8 2.1-5.2 4.5c-6 6.8-11.6 13.7-16.7 21.7l-1 2.8a4 4 0 0 0 2.2-1.5q6.7-7 13-14.3 3.8-4.6 7.2-9.7.8-1.3 1.2-3zm41.2-92.4a138 138 0 0 0-16.3 14.9l-9.2 9.6a24 24 0 0 1-9.5 6.3 34 34 0 0 1-11.6 2.2l-3.8.3q.9 2.1 1.6 3.3l11.2 18.1q5.3 8.2 10 16.7c1.7 3 2.6 6.6 4 10 1.8.7 3.4-.4 5-1.2q10.8-5 21.6-10.3c5.4-2.5 11-4.6 16-7.7 8.6-5.4 17-11.4 25.4-17.1l1-1.2q-.7-.8-1.4-1c-7.1-2.9-13.1-7.6-19.2-12.1a133 133 0 0 1-12.6-10.5 44 44 0 0 1-10.3-16.4zM136 485a36 36 0 0 0-3.3 7.3 85 85 0 0 1-13.9 25.2 35 35 0 0 1-19 12.4 63 63 0 0 1-17.6 1.7l-3.9.1q.5 1.5.9 2.2 3.7 5.5 10 7.3c3.9 1.2 7.9.9 12.4.6a27 27 0 0 0 12.1-5.8c6-5 10.1-11.4 13.4-18.3 4.4-9.1 6.6-18.8 8.6-28.6zm373.6-114.7.7 2.7 1.8 11.6q1.2 8.2 2 16.4c.3 8.6.6 17.2-.4 25.8-1 7.9-1.6 15.9-3 23.7a154 154 0 0 1-11.4 38l-.5 2c1.1-.8 1.9-1 2.4-1.6q3.3-3.1 6.2-6.4a79 79 0 0 0 15-26 76 76 0 0 0 3.5-38.3 196 196 0 0 0-14.9-47l-.6-1.4zm-377.1-163a7 7 0 0 0 .4 3.8l9.5 18.7c.6 1.2 1.6 2.3.7 4.1-7 1.5-14.4 3-22 6.4l3.3 2.1c1.1.8 2.8 1.5 2.3 3-.3.9-1.9 1.2-3 1.8l1.7 1c4.2 2.5 8.3 5.1 11.2 9.1a21 21 0 0 1 4.7 16.1 43 43 0 0 1-17.2 28.4l-4 3a6 6 0 0 0-2.6 6.1 19 19 0 0 0 1.3 4.9c2.1 4.9 5.5 8.8 9.4 12.3q3.2 2.9 5.6 6.4a9 9 0 0 1 .6 9.5l-1.9 3.7q-1.2 2.1.5 4 1.5 1.5 2.8 3.5 1.3 2.2 3.7 1.2a12 12 0 0 1 8.3-.1 48 48 0 0 1 11.1 5.2q5 2.9 10 5.5a7 7 0 0 0 5.5.6q2.8-.6 3.6 2 .8 2.2-1.8 3.4-2.6 1.3-5.2 2.2-3.6 1.5-7.9 2c-.3-2.7 2.8-2.3 3.2-4-5.2-3.2-16-3.7-20-.9q2.3 4.1-2.4 7.8c-3.3-2.5-.7-5 0-7.5a5 5 0 0 0-6.2 4.3c-.4 2.5 1.7 5.4 4.4 5.6q4.1.1 8.2-.3c1.5-.1 3-.7 5 0-2.6 3-6.2 3.2-9 4.7.1 1.3 1.8 2.2.5 3.3-1.3 1.2-2.4 0-3.3-.7q-3-2.4-5.8-5a12 12 0 0 1-3.9-7.8 13 13 0 0 0-1-4.2c-.9-1.9-.9-3.5.8-4.8l-1.2-1.8a31 31 0 0 1-4.9-9.2q-2.1-5.2 1.2-9.6 1-1 1.6-2.3a17 17 0 0 0 1.2-4.2c.4-4.2-1.6-7.2-4.5-9.7-4.7-3.9-9-8-11.5-13.8q-.3-.4-1-.6-.5.6-.6 1-.9 6.9-1.3 13.9a88 88 0 0 0 4 27.6q4.6 15.3 12.3 29.3 10 18.7 20.3 37.5a34 34 0 0 0 5.2 6.7c5 5 11.3 6.8 18 6.9q7.7 0 15.2-.7 11-1.2 22.1-2.8l13.7-2c5.2-.7 9.5 1.8 13 5.2q6 6 11.2 12.5 8.2 10.1 13.9 21.7c1.2 2.5 1.7 2.5 3.6.8q4.9-4.6 9.9-9c1.7-1.5 2.2-3 1.7-5.4a88 88 0 0 1-2.2-19.9q.1-5.8.5-11.7.4-8.5 1.5-16.8a1478 1478 0 0 1 9-57.5l6.7-37q2.3-13 4.1-26 1.3-10.2 1.6-20.6v-25q.1-2.9-.2-5.7c-.7-3.6-.3-3.9-4-4.8a146 146 0 0 0-15.3-2.6c-3.6-.5-5.1-1.4-5.5-4.8q-.3-1.8-1-3.6l-1.1-2.3-.7 6.6c-.2 2.4-.7 2.9-3.2 2.9l-4-.2c-12 0-23.9-.2-35.7.8-2.4.2-4.3-.4-5.7-2.6l-3.3-4.6c-1.6-2.1-2.2-2.4-4.6-1.5l-14.5 5.2a68 68 0 0 0-16.9 9.9 25 25 0 0 1-8 4.2l-3.2.3q.6-2.5 1.1-3.8 2.4-3.9 5.2-7.6l1.8-2.4-.4-.6-5 1c-3.7 1-7.4 1.7-11 3q-5.2 1.9-9.6-1.8a91 91 0 0 1-18.3-19.6zm214.8 224-3.7 2.3-16.5 10a74 74 0 0 0-6.7 4.7c-2.2 1.8-3.1 4-1.8 6.8q1.6 3.8 3.6 7.4 1.9 3.1 5.4 3.6 4.2.5 8.4-.3c5.4-1.2 9.3-5 13.2-8.9a7 7 0 0 0 2.1-7.7q-1.6-6.8-2.9-13.7zm-6.5-60.2c-3 7.3-5 15-8 22.7q-5.7 16.3-11 33.1 1.4-.2 1.7-.4l19.6-12.1q2-1.3 1.7-3.5l-.9-9.8-1.7-22.2-.7-7.7zm77-203.3 2.5 7.2q3 8.4 6 17.8l14.6 48.8 13.9 47.3 8.6 28.7q2.5 9.5 4.6 20 1.7 7.6 3.2 16c.9 2.6.6 5.6 2 8.1l.6-.2-1.8-9-2.8-16-1.1-5.2c-2.4-10-4.4-20-7.3-29.7-4.9-17.1-10.3-34.1-15.4-51.2l-12.2-41.2-5.7-17.3-2.9-8.4-2.9-8-3.1-8zM143.3 357.6c-1.6 0-2.9.4-3.4 2a9 9 0 0 0 10.3.4zm-24.9-58.1c-.7-.7-1.4-1.2-1.9 0q-.3 1.3-.2 2.9c2-1 2-1 2.1-2.9m1.5-29.7a3 3 0 0 0-2.2 1.4 5 5 0 0 0-.6 2.7q.1 5.8.7 11.4a19 19 0 0 0 1.6 5.5q2.3 5 7.2 2.5c1.4-.7 1.5-1.3.6-2.7l-3.2-5.3c-.4-1.7-1.6-3.3-.8-5.2 1-2.2-1.9-2.9-1.8-4.7v-3.5c-.1-1-.2-2.2-1.5-2.1m-.4-24.2a22 22 0 0 0-11.7 3.1c-1.9 1.2-2 1.8-1.2 4q1.2 3.3 2.9 6.4c1.6 2.9 2.2 3 5.2 1.9a16 16 0 0 1 8.4-1.3c5 .5 9 3.4 12.6 6.6l2.3 1.9.6-.5c-.5-2.6-.9-5.6-3.7-6.6-4-1.3-8.1-1.8-12.7-2.9l-6-.1c6-4.2 11.3-1.1 17.1.2-1.5-2.9-3.8-3.7-5.7-4.8l-6.3-3.6c-1.5-1-3-2-1.8-4.3m255.9 8.1c-5.8-.2-10.7 2-15.3 5.3l-2.6 2.9c2.2.7 3.8 1.2 5.8 1.6l3.3-1.1a27 27 0 0 1 22.6.8c3.1 1.5 5.9 1 9.1-.2l-1.1-1.8a25 25 0 0 0-11.2-6.8c-3.5-1-7.1-.6-10.6-.7m-188-91.6a8 8 0 0 0 0 3.3l6.1 24a136 136 0 0 0 11.4 27.6c.5 1 1.5 2 2.5 2.2a10 10 0 0 0 6.3-1.3l-11.8-21a308 308 0 0 1-14.5-34.8m60.2-149.7a80 80 0 0 0-15.1.9 140 140 0 0 0-17.5 3.8q-10.7 3.2-21.3 6.8-1.4.6-2.7 1.5 1 .5 1.7.3a102 102 0 0 1 31.9-1.6q7.1.8 14.2 2.2a97 97 0 0 1 31.7 14 156 156 0 0 1 45.4 45.4Q322 96 327 107a238 238 0 0 1 17.5 60q.4 3.9 4.3 4.7 4.6.9 5.4 6.3c0 2.5-1.4 4.3-3.2 6a27 27 0 0 0-6.7 9 4 4 0 0 0 2.1-1q3-3.2 5.9-6.7a14 14 0 0 0 3.2-8.3q.5-1.9.6-3.7c.2-3.1-.4-3.8-3.6-4.2l-1.8-.4c-2-.2-3.1-1.6-3.4-3.3-.8-5-.1-8.9 6.2-10.2l6.5-1q6-1 11.8-1.7c3.5-.3 4.8.8 5.7 4.2l.5 2.1c.4 4.5-.2 5.7-3.6 7.2l-1.9 1a4 4 0 0 0-1.3 1.8c-1 3.6 1.9 9.5 5.2 11l16.8 8q1 .5 1.9.7l.4-.7q-.6-.2-1-.6a57 57 0 0 0-13.7-8l-4.3-1.9a5 5 0 0 1-3.2-4.7q.1-3.4 3.2-4.7l1.5-.6c2.5-1.1 3-2 2.8-4.7l-.2-1.6c-1.7-7.3-3-14.7-5.1-22a237 237 0 0 0-20.6-50.9 187 187 0 0 0-34.9-45 113 113 0 0 0-29.4-20.6 91 91 0 0 0-25.4-8.2 154 154 0 0 0-17.8-1.9m168 148.9q.2.6.9.9l-.5-1.1zM90 97.9l-.7.3-1 1-1.2 1-9 8.8q-3.2 3.4-6.7 6.4A45 45 0 0 0 58 136.7a3 3 0 0 0-.2 1.8l1.3 4.2 1.9.7-1.2 3.8-4.4 12.3.5 1.9q3.1-6.5 5.6-12.2A214 214 0 0 1 89 100l.5-.7q0-.7.4-1zm324.4 60.2.2.5-.1.3.2.4.4.6.2-.5-.5-1zM92.5 112l-.7.4q0 .4-.7 1.1l-3.1 4.2c-1.2 1.8-3 1.4-4.6 1q-5-1.1-7.1 3.6l-6.9 14c-1.2 2.7-2.7 5.4-2.9 9l5.7.2h5.7l-2 6.6-.8 3.9h.5l1.7-3.8 5-10.6c.5-1 .8-2.5 2.9-2.3v3.1l-.7 3.6c3.5 1 2.1 4.3 2.8 6.7 2.6-.6 2.6-4.9 6.2-3.6v5.1h.5l11-26.4c-3.3 0-6.2-.5-9 .8-.6.3-1.5 0-2.7 0l5.3-10.5.6-.9q0-.7.2-1l.1-.5q0 .3-.7.5 0 .4-.6 1.1l-.8.8c-3 4-2.3 4.1-6.5 2.7-2-.7-1.9-.7-1.1-3.6l2.4-3.8q0-.7.2-1zm51.8-16.7-.6.4q-3.7 4.5-7 9.4-5.8 9-11.3 18a33 33 0 0 1-14.4 12q-.6.3-2 .4.3-2.3.9-3.9a152 152 0 0 1 5.7-13l-.2-.4-.9.6-2.3 4.1a75 75 0 0 0-11 23.8l1.8.3c4.4.3 4.7.2 6.5-4.1q1.1-2.7 3.7-3.8l4.3-1.7c1.1-.5 2.2-1.5 3.7-.8 0 1.2-.3 2.7.3 3.6 1.1 1.5 1.1 3.1 1.2 4.8q.1 1.8.7 3.7 1-1.3 1.2-2.4l10.7-29.3q4-9.5 8.3-18.9l.7-2.3zm99.7-8.5q.1 1.5.5 3 1.8 6 3.1 12 .7 5.1.7 10.2-.1 1.2-.8 2.7c-2.3-1.4-1.1-4-2.6-5.3h-3.1c-.4 1.8-.3 3.8-1.2 5-1.6 2-3.9 3.8-5.9 5.6-1 1-2 .5-2.6-.6l-1.1-2.2-4.3 2.4-8.8 3.6c-2 1-2.2 1.4-1.7 3.7l1.2 5.6q.4 2.6 3 3a40 40 0 0 1 16.5 6.7c1.4-2.5 1.4-2.5 4.2-3.8l2.3-1c2-.8 2.8-.5 3.7 1.5l1.7 4c1.5-3.6-1-6.8.4-10.5 4 4.5 6 9.8 9.4 14.2a6 6 0 0 0 .5-2.4v-9.3q.1-1.3.6-2.5l.8-.1c2.7 3.9 3.2 8.9 5.6 13a76 76 0 0 0-.2-9.8c-.1-1.1 0-1.8 1.2-2.2 2 .9 3 3.5 5.4 4-.8-7-10.6-28.5-20-41-2.8-3.1-5-7-8.5-9.6zm-66.7 17.4-.9 1.6-4.5 14q-1 4-4.9 4.7l-6.7 1.8c-.9.2-2.2.4-2.9 0s-.6-1.8-.9-2.7c-1.6 1.9-2 2.2-4.3 1.2l-9.8-5c-1.2-.7-2.3-1.7-4.2-.8l-3.5 9.5c-2.4 7-2.1 6 2.4 11.4 1.2 1.1 2.6.7 3.9.5l4-.9c3.2-.3 6.5-2 9.1-.4l14.3-4.4q1.9-.6 2.9 1.4c.5 1 .8 2.3 2 3 1-1.4-.3-3.2 1.6-4.5l3.5 6zm7 8.9c-2.4-.2-2.7.3-2.8 2.7l.1 2.9c.7 5 2.5 9.6 4.3 14.2q.2.3.6.4l2-1.2c1.2.9 2 2.2 3.8 2.2 5.1-.1 10.2.3 15.4.2q3.5 0 5.1 3c.4.8.6 2 2.2 1.7l-2-9.8c-1.3-5-2.1-10-4.3-14.8q-2.1 2.1-4.5 1.2l-3.4-.7q-8.2-1.2-16.5-2m256.3-43.2c2.3 4.1 4 8 3.5 12.3-.4 4.2.7 8.6-1 12.9-1.3-.8-2.3-2-2.9-1.9-2.9.9-4-1.4-5.7-2.8a119 119 0 0 1-7.1-7.3l-2.6-2.8-.6.5 2.8 3.9 3 4.8c.9 1.4 1.6 3 .8 5.1l-6.2-.8c-1.5-.2-2.5 0-3 1.8-.8 2.4-1 2.4-3.8 2.2l1.4 2.9q1.5 2.8-.7 4.9l-4.5 4.5a4 4 0 0 1-4.6 1.2l-16.8-4.4q-1.2-.5-2.1-1.7l-2-3.2-3.4-5.2a5 5 0 0 0-.4 2.6l1 9.5c0 2.5-.7 3-3.1 2.6l-7.8-1.4c-1.6-.3-3.2-.7-5 .7l2 5.2h6a21 21 0 0 1 11.4 6.4l6 6.5.5-.2q-.2 0-.3-1c.4-1.4-1.5-3 .5-4.4q1.2 1 2.2 2.2l4.2 6.5 2.2 3.5.6-.3-10.7-23.4 2.7.4 20 7.8q2.2 1 3.9-.9l3.8-4.1q2-2 3.3.3l1 2 5.4 10.8 4 7.7.7-.2c-1.1-2.7-1.8-5.5-3.5-8.4-1.4-4.5-4.2-8.6-5.1-13.6 3.4.8 9 8.1 14.1 18.3l1.5 1.8.4-.2-1.3-3.2q-1.8-5.4-3.4-11c-.5-2-.9-4.2.6-6.4l2.7 1.4-.7-5.1.7-.4q1 .7 1.6 1.5l5.4 8.2 1 1c-.8-5.3-5-9.4-5.6-15.6l3.8 2.8c.4-4.1.3-8 1-11.6.9-4-.5-7.4-1.5-11.1q.8 0 1.4.6l6.9 9.3q1 .9 1.7 2.2l1 1.5.5-.3a7 7 0 0 1-1.3-2.1L452.8 83c-5.5-7.8-9.1-11.7-12.1-13m-164.2 8.2c0 4 2.3 6.9 1.7 10.4l-9.2 2.2c2.3 3.4.8 5.9-1.3 8.2l-3.6 4.5q-1.4 1.5-.4 3.1l4 6.9q1 1.8 3.2 1.6h5.7c2.9-.1 5.4.5 6.9 3.4l1 1.3c.2-1.5 0-2.4.3-3.2.4-1 1-2.5 1.8-2.7q3.2-.7 6.5-.8c.3 0 .7.5 1 .7l1.8 1.6c.5-2.7-2-4.9-.6-7.7l3.1 1c-.6-3-1.7-6.1-1.7-9.1q.2-4.7 2.8-9c2.7 1.5 4 3.8 5.9 6.3 4.6 6.6 9 13.3 12.3 20.8 4.2-2 6.8 1.7 10.2 2.2a30 30 0 0 0-4.9-12.3 4 4 0 0 0-2.5-.7q-2.2.6-4.8 1.6l-2-3a98 98 0 0 0-11.8-19.6q-3-3.6-5.7-6.5l-9.8 7.1q-1.8 1.3-3.2-.4l-4.3-5.2z',
  viewBox: '0 0 600 600',
  fillRule: 'evenodd'
}

const PROVIDERS = [CLAUDE, CODEX, COMMANDCODE, NOUS]

const MONO = 'var(--font-mono, var(--dt-font-kbd, ui-monospace, monospace))'

/* ── Data ─────────────────────────────────────────────────────────────────── */

function windowLists(row) {
  const usage = (row && row.usage) || {}
  if (Array.isArray(usage.accounts) && usage.accounts.length) return usage.accounts.map(a => a.windows || [])
  return [usage.windows || []]
}

// The worst account-scoped window of a kind: model-scoped caps (Opus week,
// Sonnet week) never speak for the whole login, so they are skipped.
function worstWindow(windows, re) {
  let worst = null
  for (const w of windows) {
    if (!w || isModelWindow(w)) continue
    if (!re.test(String(w.label || ''))) continue
    if (typeof w.used_percent !== 'number') continue
    if (worst === null || w.used_percent > worst.used_percent) worst = w
  }
  return worst
}

function readProvider(rows, provider) {
  const candidates = (rows || []).filter(row => provider.slugs.includes(row.slug) && row.authenticated !== false)
  let best = null
  for (const row of candidates) {
    const accounts = (() => {
      const list = (row.usage && Array.isArray(row.usage.accounts) && row.usage.accounts) || []
      if (!list.length) return 1
      return new Set(list.map(a => (a && (a.id || a.label)) || 'account')).size
    })()
    for (const windows of windowLists(row)) {
      const session = worstWindow(windows, SESSION_RE)
      const day = worstWindow(windows, DAY_RE)
      const weekly = worstWindow(windows, WEEK_RE)
      if (!session && !day && !weekly) continue
      const fable = fableOf(windows)
      const month = monthOf(windows)
      const used = [session, day, weekly].filter(Boolean).map(w => w.used_percent)
      const score = Math.max(...used)
      if (best === null || score > best.score) best = { score, session, day, weekly, fable, month, accounts, row }
    }
  }
  const limit = candidates.map(row => row.limit).find(l => l && l.scope === 'account' && l.resets_at)
  const blockReset = limit ? limit.resets_at : null
  const sessionDead = !!(best && best.session && best.session.used_percent >= DEAD_AT)
  const dayDead = !!(best && best.day && best.day.used_percent >= DEAD_AT)
  const weeklyDead = !!(best && best.weekly && best.weekly.used_percent >= DEAD_AT)
  const blockedBy = weeklyDead ? '7D' : dayDead ? '24H' : sessionDead ? '5H' : blockReset ? 'credential' : null

  if (!best) {
    if (!blockReset) return null
    // A benched login carries only its reset and no window. It has no usable
    // quota left, so both rows read 100% used and the block line carries the
    // reset. Nothing is hatched or invented as a measured percentage.
    return {
      session: { label: '5H', used_percent: 100, synthetic: true },
      day: null,
      weekly: { label: 'limit', used_percent: 100, resets_at: blockReset, synthetic: true },
      fable: null,
      month: null,
      accounts: 1,
      blockedBy: 'credential',
      blockReset,
      synthetic: true
    }
  }
  return { ...best, blockedBy, blockReset }
}

// A reading with windows beats a blocked shell, and the profile the chat is
// focused on wins ties (routes are ordered with it first).
function mergeReads(results, provider) {
  let best = null
  for (const entry of results) {
    const read = readProvider((entry.data && entry.data.providers) || [], provider)
    if (!read) continue
    const hasWindows = !!(read.session || read.day || read.weekly)
    const used = [read.session, read.day, read.weekly].filter(Boolean).map(w => w.used_percent)
    // A measured window beats a synthetic block reading, wherever it lives.
    const score = (hasWindows && !read.synthetic ? 1000 : 0) + (used.length ? Math.max(...used) : 0)
    if (best === null || score > best.score) best = { ...read, sourceProfile: entry.profile, score }
  }
  return best
}

// Every LOCAL profile route, focused profile first. A subscription login can
// live in another profile, so a chip bound to one profile misses it.
async function loadProfiles() {
  const focused = (() => {
    try {
      return (host.state.profile && host.state.profile.get && host.state.profile.get()) || 'default'
    } catch {
      return 'default'
    }
  })()

  let routes = []
  try {
    routes = (await host.profileRoutes()) || []
  } catch {
    routes = []
  }

  const local = routes
    .filter(route => route && (route.mode === 'local' || route.profile === focused))
    .sort((a, b) => (a.profile === focused ? -1 : 0) - (b.profile === focused ? -1 : 0))
    // A fleet of more than a dozen profiles is normal here; the old 12-route
    // cap silently dropped `vest`, where the Claude subscription login lives.
    // Keep a high safety bound instead of truncating the profile that matters.
    .slice(0, 32)

  const settled = await Promise.all(
    local.map(async route => {
      try {
        const data = await host.requestProfile(route, 'model.options', { explicit_only: true }, 12_000)
        return { profile: route.profile, data }
      } catch {
        return null
      }
    })
  )
  const results = settled.filter(Boolean)

  if (!results.length) {
    try {
      const data = await host.request('model.options', { explicit_only: true })
      results.push({ profile: focused, data })
    } catch {
      /* the chip renders its no-reading state */
    }
  }
  return results
}

function useUsage() {
  return useQuery({
    queryKey: [ID, 'profiles'],
    queryFn: loadProfiles,
    refetchInterval: POLL_MS,
    staleTime: 45_000
  })
}

const usedOf = w => (w && typeof w.used_percent === 'number' ? Math.max(0, Math.min(100, w.used_percent)) : null)

function resetText(iso) {
  if (!iso) return ''
  const ms = new Date(iso).getTime() - Date.now()
  if (!(ms > 0)) return 'now'
  const m = Math.round(ms / 60000)
  const d = Math.floor(m / 1440)
  const h = Math.floor((m % 1440) / 60)
  const mm = m % 60
  return d ? `${d}d ${h}h` : h ? `${h}h ${mm}m` : `${mm}m`
}

// Compact countdown for the one-line reset strip: "2h19m", "4d2h", "23d19h".
const resetShort = iso => resetText(iso).replace(/\s+/g, '')

function tip(provider, read) {
  if (!read) return `${provider.name} · no quota reading`
  const line = (label, w) =>
    `${label}: ${w ? `${Math.round(w.used_percent)}% used${w.resets_at ? ` · resets in ${resetText(w.resets_at)}` : ''}` : '—'}`
  const via = read.sourceProfile ? `\nvia ${read.sourceProfile}` : ''
  const dayLine = read.session && read.day ? `\n${line('24H', read.day)}` : ''
  const shortLine = read.session
    ? line('5H', read.session)
    : read.day
      ? line('24H', read.day)
      : line('5H', read.session)
  const fable = read.fable
    ? `\nFABLE: ${Math.round(read.fable.used_percent)}% used${read.fable.resets_at ? ` · resets in ${resetText(read.fable.resets_at)}` : ''} (own limit)`
    : ''
  const month = read.month
    ? `\n30D: ${Math.round(read.month.used_percent)}% used${read.month.resets_at ? ` · resets in ${resetText(read.month.resets_at)}` : ''}`
    : ''
  const extra = read.accounts > 1 ? `\n${read.accounts} accounts in the pool (worst case)` : ''
  const stale = read.staleAt
    ? `\nlast reading ${Math.max(1, Math.round((Date.now() - read.staleAt) / 60000))}m ago`
    : ''
  return `${provider.name}\n${shortLine}${dayLine}\n${line('7D', read.weekly)}${month}${fable}${via}${extra}${stale}`
}

/* ── Dither ───────────────────────────────────────────────────────────────── */

const SQUARES =
  'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIzIiBoZWlnaHQ9IjUiPjxyZWN0IHdpZHRoPSIyIiBoZWlnaHQ9IjIiIGZpbGw9IiMwMDAiLz48cmVjdCB5PSIzIiB3aWR0aD0iMiIgaGVpZ2h0PSIyIiBmaWxsPSIjMDAwIi8+PC9zdmc+'
const NEUTRAL_INK = 'var(--ui-text-secondary)'
// Convention: the number is what was spent. 100% is the wall, red from 80% up.
const toneForUsed = pct => (pct !== null && pct >= 80 ? WARN_INK : NEUTRAL_INK)
const LAST_GOOD = new Map()
const STALE_MS = 15 * 60_000

// A refresh that lands on a benched key or a slow probe must not blank a bar
// that was just read: keep the last good reading for one cache window.
function withStale(provider, read) {
  if (read) {
    LAST_GOOD.set(provider.name, { read, at: Date.now() })
    return read
  }
  const previous = LAST_GOOD.get(provider.name)
  if (previous && Date.now() - previous.at < STALE_MS) return { ...previous.read, staleAt: previous.at }
  return null
}

// One bar: a hairline track and the spent share printed as a square screen
// (two aligned rows of 2px squares with 1px gaps). The ink is neutral below
// 80% used and red from 80% up; blocked is always red.
function Bar({ pct, ink, height, fade, blocked, style }) {
  const value = pct === null ? 0 : Math.max(0, Math.min(100, pct))
  const track = {
    position: 'relative',
    display: 'block',
    overflow: 'hidden',
    borderRadius: 1,
    background: blocked
      ? 'color-mix(in srgb, var(--ui-red) 20%, transparent)'
      : 'color-mix(in srgb, var(--ui-stroke-secondary) 52%, transparent)',
    height,
    ...style
  }
  const fadeMask = fade > 0 ? `linear-gradient(90deg, #000 0, #000 calc(100% - ${fade}px), transparent 100%)` : undefined
  const color = ink || NEUTRAL_INK
  return jsx('span', {
    style: track,
    children:
      value > 0
        ? jsx('span', {
            style: {
              position: 'absolute',
              left: 0,
              top: 0,
              bottom: 0,
              width: `${value}%`,
              backgroundColor: 'transparent',
              WebkitMaskImage: fadeMask,
              maskImage: fadeMask
            },
            children: jsx('span', {
              style: {
                position: 'absolute',
                inset: 0,
                backgroundColor: color,
                WebkitMaskImage: `url("${SQUARES}")`,
                maskImage: `url("${SQUARES}")`,
                WebkitMaskSize: '3px 5px',
                maskSize: '3px 5px',
                WebkitMaskRepeat: 'repeat',
                maskRepeat: 'repeat'
              }
            })
          })
        : null
  })
}

function Mark({ d, glyph, viewBox = '0 0 24 24', size = 11, tone, fillRule }) {
  if (glyph) {
    return jsx('span', {
      'aria-hidden': 'true',
      style: {
        width: size,
        height: size,
        flex: 'none',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: MONO,
        fontSize: 7.5,
        fontWeight: 650,
        letterSpacing: '-0.03em',
        lineHeight: 1,
        color: tone || 'inherit'
      },
      children: glyph
    })
  }
  return jsx('svg', {
    viewBox,
    width: size,
    height: size,
    fill: 'currentColor',
    'aria-hidden': 'true',
    style: { flex: 'none', display: 'block', color: tone || 'inherit' },
    children: jsx('path', { d, fillRule })
  })
}

function EyeIcon({ off }) {
  return jsxs('svg', {
    viewBox: '0 0 24 24',
    width: 12,
    height: 12,
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.7,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': 'true',
    style: { display: 'block' },
    children: [
      jsx('path', { d: 'M2.5 12s3.6-6 9.5-6 9.5 6 9.5 6-3.6 6-9.5 6-9.5-6-9.5-6Z', key: 'outline' }),
      jsx('circle', { cx: 12, cy: 12, r: 2.4, key: 'pupil' }),
      off ? jsx('path', { d: 'M4.5 4.5l15 15', key: 'slash' }) : null
    ]
  })
}

/* ── UI ───────────────────────────────────────────────────────────────────── */

function Unit({ provider, read }) {
  const session = usedOf(read && read.session)
  const day = usedOf(read && read.day)
  const weekly = usedOf(read && read.weekly)
  const blocked = !!(read && read.blockedBy)
  // The footer number is what was spent in the shortest window: 5h when the
  // provider reports one, then a 24h window (Nous Today), then weekly. The
  // fallback is tagged so it cannot be mistaken. A blocked login has spent its
  // quota, so it reads 100%.
  const primary = blocked ? 100 : session !== null ? session : day !== null ? day : weekly !== null ? weekly : null
  const tag = !blocked && session === null && day !== null ? '24H ' : !blocked && session === null && day === null && weekly !== null ? '7D ' : ''
  const label = primary !== null ? `${Math.round(primary)}%` : '—'
  const tone = blocked ? WARN_INK : primary !== null ? toneForUsed(primary) : 'var(--ui-text-tertiary)'
  return jsxs('span', {
    title: tip(provider, read),
    style: { display: 'inline-flex', alignItems: 'center', gap: 4, opacity: read ? (read.staleAt ? 0.75 : 1) : 0.55 },
    children: [
      jsx(Mark, { d: provider.mark, glyph: provider.glyph, viewBox: provider.viewBox, fillRule: provider.fillRule, size: provider.markSize || 11, tone: blocked || primary >= DEAD_AT ? WARN_INK : 'var(--ui-text-tertiary)' }),
      jsxs('span', {
        style: { display: 'flex', flexDirection: 'column', gap: 2, width: 20, flex: 'none' },
        children: [
          jsx(Bar, {
            pct: primary,
            ink: toneForUsed(primary),
            height: 5,
            fade: 0,
            blocked
          })
        ]
      }),
      jsxs('span', {
        style: {
          fontFamily: MONO,
          fontSize: 10,
          lineHeight: 1,
          fontVariantNumeric: 'tabular-nums',
          color: tone,
          whiteSpace: 'nowrap'
        },
        children: [tag, label]
      })
    ]
  })
}

function DetailRow({ label, pct, ink, blocked, labelInk }) {
  return jsxs('div', {
    style: { display: 'flex', alignItems: 'center', gap: 6 },
    children: [
      jsx('span', {
        style: {
          width: 34,
          flex: 'none',
          fontFamily: MONO,
          fontSize: 8.5,
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          color: labelInk || 'var(--ui-text-quaternary)'
        },
        children: label
      }),
      jsx(Bar, { pct, ink: ink || toneForUsed(pct), height: 5, fade: 0, blocked, style: { flex: 1 } }),
      jsx('span', {
        style: {
          width: 32,
          flex: 'none',
          textAlign: 'right',
          fontFamily: MONO,
          fontSize: 10,
          fontVariantNumeric: 'tabular-nums',
          color: pct === null ? 'var(--ui-text-quaternary)' : toneForUsed(pct)
        },
        children: pct === null ? '—' : `${Math.round(pct)}%`
      })
    ]
  })
}

function ResetRow({ items }) {
  return jsxs('div', {
    title: 'Time until each window resets',
    'aria-label': 'Time until each window resets',
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 4,
      flexWrap: 'nowrap',
      whiteSpace: 'nowrap',
      minWidth: 0,
      marginTop: 1,
      color: 'var(--ui-text-quaternary)'
    },
    children: [
      jsxs('svg', {
        viewBox: '0 0 24 24',
        width: 9,
        height: 9,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 2,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
        style: { flex: 'none' },
        children: [
          jsx('circle', { cx: 12, cy: 12, r: 9, key: 'c' }),
          jsx('path', { d: 'M12 7v5l3 2', key: 'p' })
        ]
      }),
      ...items.flatMap((item, index) => [
        index
          ? jsx('span', {
              key: `sep-${item.label}`,
              style: {
                width: 1,
                height: 9,
                flex: 'none',
                background: 'var(--ui-stroke-secondary)',
                opacity: 0.7
              }
            })
          : null,
        jsxs('span', {
          key: item.label,
          title: `${item.label} resets in ${resetText(item.at)}`,
          style: { display: 'inline-flex', alignItems: 'center', gap: 3, flex: 'none' },
          children: [
            jsx('span', {
              style: {
                fontFamily: MONO,
                fontSize: 7,
                lineHeight: 1.1,
                letterSpacing: '0.05em',
                textTransform: 'uppercase',
                color: item.ink || 'var(--ui-text-tertiary)',
                background: 'color-mix(in srgb, var(--ui-text-quaternary) 9%, transparent)',
                borderRadius: 3,
                padding: '1px 3px'
              },
              children: item.label
            }),
            jsx('span', {
              style: {
                fontFamily: MONO,
                fontSize: 9,
                lineHeight: 1,
                fontWeight: 500,
                fontVariantNumeric: 'tabular-nums',
                color: 'var(--ui-text-secondary)'
              },
              children: resetShort(item.at)
            })
          ]
        })
      ])
    ]
  })
}

function Block({ provider, read, hiddenFromChip, onToggleHidden }) {
  const session = usedOf(read && read.session)
  const day = usedOf(read && read.day)
  const weekly = usedOf(read && read.weekly)
  const month = usedOf(read && read.month)
  const showSession = !!(read && read.session) || !day
  const resets = [
    read && read.session && read.session.resets_at
      ? { label: '5H', at: read.session.resets_at }
      : null,
    read && read.day && read.day.resets_at
      ? { label: '24H', at: read.day.resets_at }
      : null,
    read && read.weekly && read.weekly.resets_at
      ? { label: '7D', at: read.weekly.resets_at }
      : null,
    read && read.month && read.month.resets_at
      ? { label: '30D', at: read.month.resets_at }
      : null,
    read && read.fable && read.fable.resets_at
      ? { label: 'FABLE', at: read.fable.resets_at }
      : null
  ].filter(Boolean)
  return jsxs('div', {
    style: { display: 'flex', flexDirection: 'column', gap: 7 },
    children: [
      jsxs('div', {
        style: { display: 'flex', alignItems: 'center', gap: 5 },
        children: [
          jsx('span', {
            style: { color: read && read.blockedBy ? WARN_INK : 'var(--ui-text-secondary)' },
            children: jsx(Mark, { d: provider.mark, glyph: provider.glyph, viewBox: provider.viewBox, fillRule: provider.fillRule, size: 12 })
          }),
          jsx('span', {
            style: { fontSize: 11.5, fontWeight: 500, color: 'var(--ui-text-primary)', letterSpacing: '0.01em' },
            children: provider.name
          }),
          jsx('span', { style: { flex: 1 } }),
          jsx('span', {
            style: { fontFamily: MONO, fontSize: 8.5, color: 'var(--ui-text-quaternary)' },
            children: read && read.sourceProfile ? read.sourceProfile : ''
          }),
          jsx('button', {
            type: 'button',
            title: hiddenFromChip ? `Show ${provider.name} in the chip` : `Hide ${provider.name} from the chip`,
            'aria-label': hiddenFromChip ? `Show ${provider.name} in the chip` : `Hide ${provider.name} from the chip`,
            'aria-pressed': !!hiddenFromChip,
            onClick: event => {
              event.stopPropagation()
              if (onToggleHidden) onToggleHidden()
            },
            style: {
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 16,
              height: 16,
              padding: 0,
              border: 'none',
              borderRadius: 3,
              background: 'transparent',
              color: hiddenFromChip ? 'var(--ui-text-secondary)' : 'var(--ui-text-quaternary)',
              cursor: 'pointer',
              flex: 'none'
            },
            children: jsx(EyeIcon, { off: !!hiddenFromChip })
          })
        ]
      }),
      showSession
        ? jsx(DetailRow, { label: '5H', pct: session, blocked: !!(read && read.blockedBy) })
        : null,
      read && read.day
        ? jsx(DetailRow, { label: '24H', pct: day, blocked: !!(read && read.blockedBy) })
        : null,
      jsx(DetailRow, {
        label: '7D',
        pct: weekly,
        blocked: !!(read && read.blockedBy) && weekly === 0
      }),
      read && read.month
        ? jsx(DetailRow, { label: '30D', pct: month })
        : null,
      read && read.fable
        ? jsx(DetailRow, { label: 'FABLE', pct: usedOf(read.fable), labelInk: FABLE_INK })
        : null,
      resets.length
        ? jsx(ResetRow, { items: resets })
        : null
    ]
  })
}

function Chip({ hiddenAtom, setHidden }) {
  const query = useUsage()
  const results = query.data || []
  const units = PROVIDERS.map(provider => [
    provider,
    withStale(provider, mergeReads(results, provider))
  ])
  const hidden = (hiddenAtom && useValue(hiddenAtom)) || []
  const visibleUnits = units.filter(([provider]) => !hidden.includes(provider.name))
  const allHidden = visibleUnits.length === 0
  const toggleHidden = name => {
    if (!setHidden) return
    const next = hidden.includes(name) ? hidden.filter(n => n !== name) : [...hidden, name]
    setHidden(next)
  }

  return jsxs(Popover, {
    children: [
      jsx(PopoverTrigger, {
        asChild: true,
        children: jsx('button', {
          type: 'button',
          title: `Provider quotas (% used)${allHidden ? ' · all hidden' : ''}${query.isError ? ' · read failed' : ''}`,
          onClick: () => {
            haptic('tap')
            query.refetch()
          },
          className: cn(
            'inline-flex h-full items-center gap-2 px-1.5 transition-colors',
            'text-(--ui-text-tertiary) hover:bg-(--chrome-action-hover) hover:text-(--ui-text-primary)'
          ),
          style: { borderRadius: 3 },
          children: allHidden
            ? jsx('span', {
                title: 'All providers hidden · click to show',
                style: {
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  color: 'var(--ui-text-quaternary)',
                  fontFamily: MONO,
                  fontSize: 9
                },
                children: [jsx(EyeIcon, { off: true, key: 'eye' }), 'hidden']
              })
            : visibleUnits.map(([provider, read], index) => [
                index
                  ? jsx('span', {
                      key: `divider-${provider.name}`,
                      style: { width: 1, height: 11, flex: 'none', background: 'var(--ui-stroke-secondary)', opacity: 0.85 }
                    })
                  : null,
                jsx(Unit, { key: provider.name, provider, read })
              ])
        })
      }),
      jsx(PopoverContent, {
        side: 'top',
        align: 'end',
        className: 'w-64',
        children: jsxs('div', {
          style: { display: 'flex', flexDirection: 'column', gap: 11, padding: '3px 2px 1px' },
          children: [
            ...units.map(([provider, read], index) => [
              index
                ? jsx('span', {
                    key: `divider-${provider.name}`,
                    style: { height: 1, background: 'var(--ui-stroke-secondary)', opacity: 0.7 }
                  })
                : null,
              jsx(Block, {
                key: provider.name,
                provider,
                read,
                hiddenFromChip: hidden.includes(provider.name),
                onToggleHidden: () => toggleHidden(provider.name)
              })
            ]),
            jsxs('div', {
              style: { display: 'flex', justifyContent: 'flex-end', marginTop: -5 },
              children: jsx('button', {
                type: 'button',
                title: query.isError ? 'Read failed · try again' : 'Refresh now',
                'aria-label': 'Refresh now',
                onClick: () => {
                  haptic('tap')
                  query.refetch()
                },
                style: {
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 20,
                  height: 20,
                  padding: 0,
                  border: 'none',
                  borderRadius: 4,
                  background: 'transparent',
                  color: query.isError ? WARN_INK : 'var(--ui-text-quaternary)',
                  cursor: 'pointer'
                },
                children: jsx('svg', {
                  viewBox: '0 0 24 24',
                  width: 12,
                  height: 12,
                  fill: 'none',
                  stroke: 'currentColor',
                  strokeWidth: 1.8,
                  strokeLinecap: 'round',
                  strokeLinejoin: 'round',
                  className: query.isFetching ? 'animate-spin' : '',
                  children: [
                    jsx('path', { d: 'M20 11a8 8 0 1 0-2.3 5.7' }),
                    jsx('path', { d: 'M20 4v7h-7' })
                  ]
                })
              })
            })
          ]
        })
      })
    ]
  })
}

function loadHidden(storage) {
  try {
    const saved = storage && typeof storage.get === 'function' ? storage.get('hiddenFromChip', []) : []
    return Array.isArray(saved) ? saved.filter(name => PROVIDERS.some(p => p.name === name)) : []
  } catch {
    return []
  }
}

export default {
  id: ID,
  name: 'AI Usage Strip',
  resetCache: () => LAST_GOOD.clear(),
  register(ctx) {
    const hiddenAtom = atom(loadHidden(ctx.storage))
    const setHidden = next => {
      hiddenAtom.set(next)
      try {
        if (ctx.storage && typeof ctx.storage.set === 'function') ctx.storage.set('hiddenFromChip', next)
      } catch {
        /* keep the in-memory preference if storage is unavailable */
      }
    }
    ctx.register({
      id: 'chip',
      area: 'statusBar.right',
      order: 150,
      render: () => jsx(Chip, { hiddenAtom, setHidden })
    })
  }
}

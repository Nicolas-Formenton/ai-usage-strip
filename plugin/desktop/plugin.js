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
 * calls of its own, no credentials, no files, no storage.
 */
import { cn, haptic, host, Popover, PopoverContent, PopoverTrigger, useQuery } from '@hermes/plugin-sdk'
import { jsx, jsxs } from 'react/jsx-runtime'

const ID = 'ai-usage-strip'
const POLL_MS = 90_000
const WARN_INK = 'var(--ui-red)'
const FABLE_INK = 'var(--ui-orange, #D97757)'
const DEAD_AT = 99.5
// The subscription provider labels a model-scoped cap "<Model> week" and leaves
// scope at its "account" default, so the label is the only reliable marker.
const MODEL_LABEL_RE = /fable|opus|sonnet|mythos|haiku/i
const isModelWindow = w => !!w && (w.scope === 'model' || MODEL_LABEL_RE.test(String(w.label || '')))
const fableOf = windows =>
  (windows || []).find(w => /fable/i.test(String(w.label || '')) && typeof w.used_percent === 'number') || null
const monthOf = windows =>
  (windows || []).find(
    w =>
      !isModelWindow(w) &&
      /monthly|month|30\s*d/i.test(String(w.label || '')) &&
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
const PROVIDERS = [CLAUDE, CODEX, COMMANDCODE]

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
      const session = worstWindow(windows, /session|5\s*h/i)
      const weekly = worstWindow(windows, /week|7\s*d|weekly/i)
      if (!session && !weekly) continue
      const fable = fableOf(windows)
      const month = monthOf(windows)
      const used = [session, weekly].filter(Boolean).map(w => w.used_percent)
      const score = Math.max(...used)
      if (best === null || score > best.score) best = { score, session, weekly, fable, month, accounts, row }
    }
  }
  const limit = candidates.map(row => row.limit).find(l => l && l.scope === 'account' && l.resets_at)
  const blockReset = limit ? limit.resets_at : null
  const sessionDead = !!(best && best.session && best.session.used_percent >= DEAD_AT)
  const weeklyDead = !!(best && best.weekly && best.weekly.used_percent >= DEAD_AT)
  const blockedBy = weeklyDead ? '7D' : sessionDead ? '5h' : blockReset ? 'credential' : null

  if (!best) {
    if (!blockReset) return null
    // A benched login carries only its reset and no window. It has no usable
    // quota left, so both rows read 100% used and the block line carries the
    // reset. Nothing is hatched or invented as a measured percentage.
    return {
      session: { label: '5h', used_percent: 100, synthetic: true },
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
    const hasWindows = !!(read.session || read.weekly)
    const used = [read.session, read.weekly].filter(Boolean).map(w => w.used_percent)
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
    .slice(0, 12)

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
  const fable = read.fable
    ? `\nFable: ${Math.round(read.fable.used_percent)}% used${read.fable.resets_at ? ` · resets in ${resetText(read.fable.resets_at)}` : ''} (own limit)`
    : ''
  const month = read.month
    ? `\n30D: ${Math.round(read.month.used_percent)}% used${read.month.resets_at ? ` · resets in ${resetText(read.month.resets_at)}` : ''}`
    : ''
  const blocked = read.blockedBy
    ? `\nBLOCKED by ${read.blockedBy}${read.blockReset ? ` · resets in ${resetText(read.blockReset)}` : ''}${read.synthetic ? ' · windows not reported' : ''}`
    : ''
  const extra = read.accounts > 1 ? `\n${read.accounts} accounts in the pool (worst case)` : ''
  const stale = read.staleAt
    ? `\nlast reading ${Math.max(1, Math.round((Date.now() - read.staleAt) / 60000))}m ago`
    : ''
  return `${provider.name}\n${line('5h', read.session)}\n${line('7D', read.weekly)}${month}${fable}${blocked}${via}${extra}${stale}`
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

function Mark({ d, glyph, viewBox = '0 0 24 24', size = 11, tone }) {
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
    children: jsx('path', { d })
  })
}

/* ── UI ───────────────────────────────────────────────────────────────────── */

function Unit({ provider, read }) {
  const session = usedOf(read && read.session)
  const weekly = usedOf(read && read.weekly)
  const blocked = !!(read && read.blockedBy)
  // The footer number is what was spent in the 5h window. With no 5h window at
  // all it falls back to the weekly one, tagged so it cannot be mistaken. A
  // blocked login has spent its quota, so it reads 100%.
  const primary = blocked ? 100 : session !== null ? session : weekly !== null ? weekly : null
  const tagged = !blocked && session === null && weekly !== null
  const label = primary !== null ? `${Math.round(primary)}%` : '—'
  const tone = blocked ? WARN_INK : primary !== null ? toneForUsed(primary) : 'var(--ui-text-tertiary)'
  return jsxs('span', {
    title: tip(provider, read),
    style: { display: 'inline-flex', alignItems: 'center', gap: 4, opacity: read ? (read.staleAt ? 0.75 : 1) : 0.55 },
    children: [
      jsx(Mark, { d: provider.mark, glyph: provider.glyph, viewBox: provider.viewBox, size: provider.markSize || 11, tone: blocked || primary >= DEAD_AT ? WARN_INK : 'var(--ui-text-tertiary)' }),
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
        children: [tagged ? '7D ' : '', label]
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

function Block({ provider, read }) {
  const session = usedOf(read && read.session)
  const weekly = usedOf(read && read.weekly)
  const month = usedOf(read && read.month)
  const resets = [
    read && read.session && read.session.resets_at
      ? { label: '5h', at: read.session.resets_at }
      : null,
    read && read.weekly && read.weekly.resets_at
      ? { label: '7D', at: read.weekly.resets_at }
      : null,
    read && read.month && read.month.resets_at
      ? { label: '30D', at: read.month.resets_at }
      : null,
    read && read.fable && read.fable.resets_at
      ? { label: 'Fable', at: read.fable.resets_at, ink: FABLE_INK }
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
            children: jsx(Mark, { d: provider.mark, glyph: provider.glyph, viewBox: provider.viewBox, size: 12 })
          }),
          jsx('span', {
            style: { fontSize: 11.5, fontWeight: 500, color: 'var(--ui-text-primary)', letterSpacing: '0.01em' },
            children: provider.name
          }),
          jsx('span', { style: { flex: 1 } }),
          jsx('span', {
            style: { fontFamily: MONO, fontSize: 8.5, color: 'var(--ui-text-quaternary)' },
            children: read && read.sourceProfile ? read.sourceProfile : ''
          })
        ]
      }),
      jsx(DetailRow, { label: '5h', pct: session, blocked: !!(read && read.blockedBy) }),
      jsx(DetailRow, {
        label: '7D',
        pct: weekly,
        blocked: !!(read && read.blockedBy) && weekly === 0
      }),
      read && read.month
        ? jsx(DetailRow, { label: '30D', pct: month })
        : null,
      read && read.fable
        ? jsx(DetailRow, { label: 'Fable', pct: usedOf(read.fable), labelInk: FABLE_INK })
        : null,
      read && read.blockedBy
        ? jsx('span', {
            style: { fontSize: 9, lineHeight: 1.4, color: WARN_INK, marginTop: 1 },
            children: `account blocked${read.blockReset ? ` · resets in ${resetText(read.blockReset)}` : ''}${read.synthetic ? ' · windows not reported' : ''}`
          })
        : null,
      resets.length
        ? jsx(ResetRow, { items: resets })
        : null
    ]
  })
}

function Chip() {
  const query = useUsage()
  const results = query.data || []
  const units = PROVIDERS.map(provider => [
    provider,
    withStale(provider, mergeReads(results, provider))
  ])

  return jsxs(Popover, {
    children: [
      jsx(PopoverTrigger, {
        asChild: true,
        children: jsx('button', {
          type: 'button',
          title: `Provider quotas (% used)${query.isError ? ' · read failed' : ''}`,
          onClick: () => {
            haptic('tap')
            query.refetch()
          },
          className: cn(
            'inline-flex h-full items-center gap-2 px-1.5 transition-colors',
            'text-(--ui-text-tertiary) hover:bg-(--chrome-action-hover) hover:text-(--ui-text-primary)'
          ),
          style: { borderRadius: 3 },
          children: units.map(([provider, read], index) => [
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
              jsx(Block, { key: provider.name, provider, read })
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

export default {
  id: ID,
  name: 'AI Usage Strip',
  resetCache: () => LAST_GOOD.clear(),
  register(ctx) {
    ctx.register({
      id: 'chip',
      area: 'statusBar.right',
      order: 150,
      render: () => jsx(Chip, {})
    })
  }
}

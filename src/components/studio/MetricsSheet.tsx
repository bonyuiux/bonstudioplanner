'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Sheet, { label, bodyCopy, primaryBtn, ghostBtn } from '@/components/overview/Sheet'
import { saveMetrics, type MetricsInput } from '@/lib/actions/studio'
import { monthName } from '@/lib/studio'
import type { StudioMetrics } from '@/lib/types'

const FIELDS: { key: keyof MetricsInput; label: string; hint: string }[] = [
  { key: 'ig_followers',    label: 'Instagram followers',      hint: 'Instagram app → your profile' },
  { key: 'ig_reach',        label: 'Instagram reach, 28 days', hint: 'Professional dashboard → Accounts reached' },
  { key: 'gbp_views',       label: 'Google profile views',     hint: 'Google Business Profile → Performance' },
  { key: 'google_reviews',  label: 'Google reviews (total)',   hint: 'The number next to your stars' },
  { key: 'site_visitors',   label: 'Website visitors',         hint: 'Filled from Google Analytics' },
  { key: 'whatsapp_clicks', label: 'WhatsApp clicks',          hint: 'Filled from Google Analytics' },
]

const empty: MetricsInput = {
  ig_followers: null, ig_reach: null, site_visitors: null,
  whatsapp_clicks: null, gbp_views: null, google_reviews: null,
}

function pick(row: StudioMetrics | undefined): MetricsInput {
  if (!row) return { ...empty }
  return {
    ig_followers: row.ig_followers, ig_reach: row.ig_reach, site_visitors: row.site_visitors,
    whatsapp_clicks: row.whatsapp_clicks, gbp_views: row.gbp_views, google_reviews: row.google_reviews,
  }
}

export default function MetricsSheet({
  months, existing, onClose,
}: { months: string[]; existing: StudioMetrics[]; onClose: () => void }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [month, setMonth] = useState(months[0])
  const [values, setValues] = useState<MetricsInput>(pick(existing.find(m => m.month === months[0])))
  const [error, setError] = useState<string | null>(null)

  function switchMonth(m: string) {
    setMonth(m)
    setValues(pick(existing.find(x => x.month === m)))
  }

  function save() {
    setError(null)
    start(async () => {
      const r = await saveMetrics(month, values)
      if (r?.error) { setError(r.error); return }
      router.refresh()
      onClose()
    })
  }

  return (
    <Sheet onClose={onClose}>
      <h3 style={{ fontFamily: 'Italiana, serif', fontSize: 28, fontWeight: 400, margin: '0 34px 6px 0' }}>Monthly numbers</h3>
      <p style={bodyCopy}>Leave a box empty if you don&rsquo;t have the number. You can change it later.</p>

      <div style={{ display: 'flex', gap: 24, marginBottom: 20 }} role="radiogroup" aria-label="Month">
        {months.map(m => (
          <button
            key={m}
            role="radio"
            aria-checked={m === month}
            onClick={() => switchMonth(m)}
            style={{
              background: 'none', border: 'none', cursor: 'pointer', padding: '6px 0', minHeight: 44,
              fontFamily: 'Jost, sans-serif', fontSize: 14, color: m === month ? 'var(--fg)' : 'var(--fg-muted)',
              borderBottom: `1px solid ${m === month ? '#F1C76D' : 'transparent'}`,
            }}
          >
            {monthName(m)}
          </button>
        ))}
      </div>

      {FIELDS.map(f => (
        <label key={f.key} style={{ display: 'block', marginBottom: 16 }}>
          <span style={{ ...label, display: 'block' }}>{f.label}</span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            value={values[f.key] ?? ''}
            onChange={e => {
              const v = e.target.value
              setValues(prev => ({ ...prev, [f.key]: v === '' ? null : Math.max(0, Math.round(Number(v))) }))
            }}
            style={{
              width: '100%', background: 'transparent', border: 'none',
              borderBottom: '1px solid var(--border-emphasis)', color: 'var(--fg)',
              fontFamily: 'Jost, sans-serif', fontSize: 18, fontWeight: 300, padding: '6px 0', outline: 'none',
            }}
          />
          <span style={{ fontSize: 11, color: 'var(--fg-muted)' }}>{f.hint}</span>
        </label>
      ))}

      {error && <p style={{ ...bodyCopy, color: '#BC3B3B' }}>{error}</p>}

      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 8 }}>
        <button onClick={onClose} style={ghostBtn}>Cancel</button>
        <button onClick={save} disabled={pending} style={{ ...primaryBtn, opacity: pending ? 0.6 : 1 }}>
          {pending ? 'Saving…' : 'Save'}
        </button>
      </div>
    </Sheet>
  )
}

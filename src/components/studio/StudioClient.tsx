'use client'

import { useOptimistic, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import MetricsSheet from './MetricsSheet'
import LeadSheet from './LeadSheet'
import { tickRule, untickRule, setLeadStatus, toggleStudioMilestone } from '@/lib/actions/studio'
import { monthName } from '@/lib/studio'
import type { LeadStatus, PhaseMilestone, StudioLead, StudioMetrics } from '@/lib/types'

export interface WeekRow {
  id: string
  title: string
  meta: string
  target: number
  done: number
}

type Props =
  | { empty: true }
  | {
      empty?: false
      studioName: string
      weekNumber: number
      weekText: string
      week: WeekRow[]
      streak: number
      history: boolean[]
      phaseTitle: string | null
      milestones: PhaseMilestone[]
      metrics: StudioMetrics[]
      leads: StudioLead[]
      lastMonth: string
      thisMonth: string
    }

const YELLOW = '#F1C76D'
const ORANGE = '#DB7442'

const serif: React.CSSProperties = { fontFamily: 'Italiana, serif', fontWeight: 400 }
const muted: React.CSSProperties = { color: 'var(--fg-muted)' }
const small: React.CSSProperties = { fontSize: 12, color: 'var(--fg-muted)' }

const linkBtn: React.CSSProperties = {
  background: 'none', border: 'none', borderBottom: '1px solid var(--fg)', color: 'var(--fg)',
  padding: '4px 0', minHeight: 44, cursor: 'pointer', fontFamily: 'Jost, sans-serif',
  fontSize: 13, fontWeight: 400,
}

function SectionHead({ title, aside }: { title: string; aside?: React.ReactNode }) {
  return (
    <div className="studio-head">
      <h2 style={{ ...serif, fontSize: 28, margin: 0, color: 'var(--fg)' }}>{title}</h2>
      {aside && <div style={{ fontSize: 13, ...muted }}>{aside}</div>}
    </div>
  )
}

export default function StudioClient(props: Props) {
  if (props.empty) {
    return (
      <div className="studio-page">
        <h1 style={{ ...serif, fontSize: 56, margin: 0 }}>Studio</h1>
        <p style={{ ...muted, marginTop: 8 }}>
          No category is set as the studio yet. In Supabase, set <code>studio = true</code> on one category.
        </p>
      </div>
    )
  }
  return <Studio {...props} />
}

function Studio({
  studioName, weekNumber, weekText, week, streak, history, phaseTitle, milestones,
  metrics, leads, lastMonth, thisMonth,
}: Exclude<Props, { empty: true }>) {
  const router = useRouter()
  const [, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [metricsOpen, setMetricsOpen] = useState(false)
  const [leadOpen, setLeadOpen] = useState<StudioLead | 'new' | null>(null)

  // ─── This week (optimistic ticks) ───────────────────────────────────────────
  const [rows, bump] = useOptimistic(
    week,
    (state: WeekRow[], a: { id: string; delta: number }) =>
      state.map(r => (r.id === a.id ? { ...r, done: Math.max(0, r.done + a.delta) } : r)),
  )

  function tick(r: WeekRow, delta: 1 | -1) {
    setError(null)
    start(async () => {
      bump({ id: r.id, delta })
      const res = delta > 0 ? await tickRule(r.id) : await untickRule(r.id)
      if (res?.error) setError(res.error)
      router.refresh()
    })
  }

  const totalTarget = rows.reduce((n, r) => n + r.target, 0)
  const totalDone = rows.reduce((n, r) => n + Math.min(r.done, r.target), 0)
  const pct = totalTarget ? Math.round((totalDone / totalTarget) * 100) : 0
  const weekComplete = rows.length > 0 && rows.every(r => r.done >= r.target)
  const shownHistory = history.map((h, i) => (i === history.length - 1 ? weekComplete : h))
  const shownStreak = streak + (weekComplete && !history[history.length - 1] ? 1 : 0)
    - (!weekComplete && history[history.length - 1] ? 1 : 0)

  // ─── Milestones (optimistic) ────────────────────────────────────────────────
  const [ms, flip] = useOptimistic(
    milestones,
    (state: PhaseMilestone[], a: { id: string; done: boolean }) =>
      state.map(m => (m.id === a.id ? { ...m, done: a.done } : m)),
  )
  const doingIndex = ms.findIndex(m => !m.done)

  function toggleMilestone(m: PhaseMilestone) {
    start(async () => {
      flip({ id: m.id, done: !m.done })
      const res = await toggleStudioMilestone(m.id, !m.done)
      if (res?.error) setError(res.error)
      router.refresh()
    })
  }

  // ─── Numbers ────────────────────────────────────────────────────────────────
  const byMonth = new Map(metrics.map(m => [m.month, m]))
  const cur = byMonth.get(lastMonth) ?? null
  const prevKey = (() => {
    const d = new Date(lastMonth + 'T00:00:00Z')
    d.setUTCMonth(d.getUTCMonth() - 1)
    return d.toISOString().slice(0, 10)
  })()
  const prev = byMonth.get(prevKey) ?? null

  const inMonth = (l: StudioLead, key: string) => l.enquired_on.slice(0, 7) === key.slice(0, 7)
  const leadsCur = leads.filter(l => inMonth(l, lastMonth))
  const leadsPrev = leads.filter(l => inMonth(l, prevKey))

  type Tile = { label: string; value: number | null; before: number | null; source: string }
  const tiles: Tile[] = [
    { label: 'Instagram followers', value: cur?.ig_followers ?? null, before: prev?.ig_followers ?? null, source: 'You type · monthly' },
    { label: 'Instagram reach, 28 days', value: cur?.ig_reach ?? null, before: prev?.ig_reach ?? null, source: 'You type · monthly' },
    { label: 'Website visitors', value: cur?.site_visitors ?? null, before: prev?.site_visitors ?? null, source: 'Google Analytics' },
    { label: 'WhatsApp clicks', value: cur?.whatsapp_clicks ?? null, before: prev?.whatsapp_clicks ?? null, source: 'Google Analytics' },
    { label: 'Google profile views', value: cur?.gbp_views ?? null, before: prev?.gbp_views ?? null, source: 'You type · monthly' },
    { label: 'Google reviews', value: cur?.google_reviews ?? null, before: prev?.google_reviews ?? null, source: 'You type · monthly' },
    { label: 'Real enquiries', value: leadsCur.length, before: leadsPrev.length, source: 'From your enquiry log' },
    { label: 'Bookings', value: leadsCur.filter(l => l.status === 'booked').length, before: leadsPrev.filter(l => l.status === 'booked').length, source: 'From your enquiry log' },
  ]

  // ─── Enquiries ──────────────────────────────────────────────────────────────
  function changeStatus(l: StudioLead, status: LeadStatus) {
    start(async () => {
      const res = await setLeadStatus(l.id, status)
      if (res?.error) setError(res.error)
      router.refresh()
    })
  }

  return (
    <div className="studio-page">
      {/* Header */}
      <section className="studio-top">
        <div>
          <h1 style={{ ...serif, fontSize: 56, lineHeight: 1.1, margin: 0 }}>Studio</h1>
          <p style={{ ...muted, margin: '8px 0 0' }}>
            Week {weekNumber} · {weekText}. {studioName}. Your Monday review takes 15 minutes.
          </p>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8 }}>
          <div style={{ fontSize: 13, ...muted }}>
            Streak · {shownStreak === 0 ? 'starts this week' : `${shownStreak} week${shownStreak === 1 ? '' : 's'}`}
          </div>
          <div style={{ display: 'flex', gap: 6 }} aria-label={`Last 8 weeks: ${shownHistory.filter(Boolean).length} complete`}>
            {shownHistory.map((h, i) => (
              <span
                key={i}
                style={{
                  display: 'block', width: 24, height: 2,
                  background: h ? YELLOW : 'var(--border-emphasis)',
                }}
              />
            ))}
          </div>
        </div>
      </section>

      {error && <p style={{ color: '#BC3B3B', margin: 0 }}>{error}</p>}

      <section className="studio-split">
        {/* This week */}
        <div>
          <SectionHead title="This week" aside={`${totalDone} of ${totalTarget} done`} />
          <div style={{ height: 1, background: 'var(--border-hairline)', position: 'relative' }}>
            <div style={{ position: 'absolute', left: 0, top: -1, height: 2, width: `${pct}%`, background: YELLOW, transition: 'width 300ms ease' }} />
          </div>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {rows.map(r => {
              const full = r.done >= r.target
              return (
                <li key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 8, borderBottom: '1px solid var(--border-hairline)' }}>
                  <button
                    onClick={() => (full ? tick(r, -1) : tick(r, 1))}
                    aria-label={full ? `Undo one ${r.title}` : `Mark one ${r.title} done`}
                    style={{
                      flex: 1, minHeight: 56, display: 'flex', alignItems: 'center', gap: 16,
                      background: 'none', border: 'none', color: 'var(--fg)', textAlign: 'left',
                      cursor: 'pointer', padding: '12px 0', fontFamily: 'Jost, sans-serif', fontSize: 14, fontWeight: 300,
                    }}
                  >
                    <span aria-hidden style={{ display: 'flex', gap: 3, flex: '0 0 auto', width: 52 }}>
                      {Array.from({ length: r.target }).map((_, i) => (
                        <span key={i} style={{ display: 'block', height: 14, width: Math.max(6, Math.floor(40 / r.target)), border: `1px solid ${i < r.done ? YELLOW : 'var(--border-emphasis)'}`, background: i < r.done ? YELLOW : 'transparent' }} />
                      ))}
                    </span>
                    <span style={{ flex: 1, color: full ? 'var(--fg-muted)' : 'var(--fg)', textDecoration: full ? 'line-through' : 'none' }}>
                      {r.title}
                    </span>
                    <span style={small}>{Math.min(r.done, 99)} of {r.target} · {r.meta}</span>
                  </button>
                  {r.done > 0 && !full && (
                    <button
                      onClick={() => tick(r, -1)}
                      aria-label={`Undo one ${r.title}`}
                      title="Undo one"
                      style={{ background: 'none', border: 'none', color: 'var(--fg-muted)', cursor: 'pointer', width: 44, height: 44, fontSize: 16 }}
                    >
                      −
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
          <p style={{ ...small, fontSize: 13, margin: '16px 0 0' }}>
            These are your {studioName} repeat tasks. Ticking here ticks them on the Board too.
          </p>
        </div>

        {/* Numbers */}
        <div>
          <SectionHead title="Numbers" aside={`${monthName(lastMonth)} vs ${monthName(prevKey)}`} />
          <div className="studio-tiles">
            {tiles.map(t => {
              const delta = t.value != null && t.before != null ? t.value - t.before : null
              return (
                <div key={t.label} style={{ padding: '20px 0', borderBottom: '1px solid var(--border-hairline)' }}>
                  <div style={{ fontSize: 13, ...muted }}>{t.label}</div>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, marginTop: 4 }}>
                    <span style={{ ...serif, fontSize: 36, lineHeight: 1.1, color: t.value == null ? 'var(--fg-muted)' : 'var(--fg)' }}>
                      {t.value == null ? '—' : t.value.toLocaleString('en-GB')}
                    </span>
                    {delta != null && delta !== 0 && (
                      <span style={{ fontSize: 13, color: delta < 0 ? ORANGE : 'var(--fg-muted)' }}>
                        {delta > 0 ? '+' : '−'}{Math.abs(delta).toLocaleString('en-GB')}
                      </span>
                    )}
                  </div>
                  <div style={{ ...small, marginTop: 4 }}>{t.source}</div>
                </div>
              )
            })}
          </div>
          <button onClick={() => setMetricsOpen(true)} style={{ ...linkBtn, marginTop: 16 }}>
            Enter {monthName(lastMonth)}&rsquo;s numbers
          </button>
        </div>
      </section>

      {/* Milestones */}
      <section>
        <SectionHead
          title="Milestones"
          aside={<>{phaseTitle ?? 'No open phase'} · <Link href="/overview" style={{ color: 'inherit' }}>edit on Overview</Link></>}
        />
        {ms.length === 0 ? (
          <p style={{ ...muted, marginTop: 24 }}>Open a phase for this area on the Overview page and add milestones.</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <ol className="studio-timeline" style={{ gridTemplateColumns: `repeat(${ms.length}, minmax(180px, 1fr))` }}>
              {ms.map((m, i) => {
                const state = m.done ? 'done' : i === doingIndex ? 'doing' : 'todo'
                const lit = state !== 'todo'
                return (
                  <li key={m.id} style={{ paddingRight: 24 }}>
                    <div style={{ position: 'relative', height: 12, display: 'flex', alignItems: 'center' }}>
                      <div style={{ position: 'absolute', left: 0, right: 0, top: 5, borderTop: `1px ${lit ? 'solid' : 'dashed'} ${lit ? YELLOW : 'var(--border-emphasis)'}` }} />
                      <span style={{ position: 'relative', width: 11, height: 11, borderRadius: '50%', border: `1px solid ${lit ? YELLOW : 'var(--fg-muted)'}`, background: state === 'done' ? YELLOW : 'var(--bg)' }} />
                    </div>
                    <div style={{ ...small, marginTop: 16 }}>{m.target || ' '}</div>
                    <div style={{ fontSize: 15, marginTop: 4, color: 'var(--fg)' }}>{m.label}</div>
                    <button
                      onClick={() => toggleMilestone(m)}
                      style={{ ...small, background: 'none', border: 'none', padding: '8px 0', minHeight: 44, cursor: 'pointer', color: state === 'doing' ? 'var(--fg)' : 'var(--fg-muted)', textDecoration: 'underline', textUnderlineOffset: 4 }}
                    >
                      {state === 'done' ? 'Done · undo' : state === 'doing' ? 'Doing · mark done' : 'Not started'}
                    </button>
                  </li>
                )
              })}
            </ol>
          </div>
        )}
      </section>

      {/* Enquiries */}
      <section>
        <SectionHead
          title="Enquiries"
          aside={<button onClick={() => setLeadOpen('new')} style={linkBtn}>+ Log an enquiry</button>}
        />
        {leads.length === 0 ? (
          <p style={{ ...muted, marginTop: 24 }}>
            No enquiries logged yet. Add one each time someone asks about a shoot, even if they never book.
          </p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', minWidth: 720, borderCollapse: 'collapse', fontSize: 14 }}>
              <thead>
                <tr style={{ ...small, textAlign: 'left' }}>
                  <th style={th}>Date</th>
                  <th style={th}>Found me via</th>
                  <th style={th}>Service</th>
                  <th style={th}>Status</th>
                  <th style={{ ...th, textAlign: 'right' }}>Value (HKD)</th>
                  <th style={th}><span className="sr-only">Edit</span></th>
                </tr>
              </thead>
              <tbody>
                {leads.map(l => (
                  <tr key={l.id} style={{ borderTop: '1px solid var(--border-hairline)' }}>
                    <td style={td}>{new Date(l.enquired_on + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })}</td>
                    <td style={td}>{l.source || '—'}</td>
                    <td style={td}>{l.service || '—'}</td>
                    <td style={td}>
                      <select
                        value={l.status}
                        onChange={e => changeStatus(l, e.target.value as LeadStatus)}
                        aria-label={`Status of ${l.service || 'enquiry'}`}
                        style={{ background: 'transparent', color: l.status === 'lost' ? 'var(--fg-muted)' : 'var(--fg)', border: 'none', borderBottom: '1px solid var(--border-emphasis)', fontFamily: 'Jost, sans-serif', fontSize: 14, padding: '4px 0' }}
                      >
                        <option value="new">New</option>
                        <option value="quoted">Quoted</option>
                        <option value="booked">Booked</option>
                        <option value="lost">No reply / lost</option>
                      </select>
                    </td>
                    <td style={{ ...td, textAlign: 'right' }}>{l.value_hkd != null ? l.value_hkd.toLocaleString('en-GB') : '—'}</td>
                    <td style={{ ...td, textAlign: 'right', paddingRight: 0 }}>
                      <button onClick={() => setLeadOpen(l)} style={{ ...small, background: 'none', border: 'none', cursor: 'pointer', textDecoration: 'underline', textUnderlineOffset: 4, minHeight: 44 }}>
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p style={{ ...small, fontSize: 13, margin: '16px 0 0' }}>
          WhatsApp messages from the website end with &ldquo;(sent from bonstudiohk.com · …)&rdquo;, which tells you where they found you.
        </p>
      </section>

      {metricsOpen && (
        <MetricsSheet
          months={[lastMonth, thisMonth]}
          existing={metrics}
          onClose={() => setMetricsOpen(false)}
        />
      )}
      {leadOpen && (
        <LeadSheet
          lead={leadOpen === 'new' ? null : leadOpen}
          sources={Array.from(new Set(leads.map(l => l.source).filter(Boolean)))}
          onClose={() => setLeadOpen(null)}
        />
      )}
    </div>
  )
}

const th: React.CSSProperties = { fontWeight: 400, padding: '16px 16px 12px 0' }
const td: React.CSSProperties = { padding: '12px 16px 12px 0', color: 'var(--fg)' }

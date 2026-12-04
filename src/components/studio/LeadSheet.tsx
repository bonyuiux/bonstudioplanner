'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Sheet, { label, bodyCopy, primaryBtn, ghostBtn } from '@/components/overview/Sheet'
import { saveLead, deleteLead } from '@/lib/actions/studio'
import type { LeadStatus, StudioLead } from '@/lib/types'

const DEFAULT_SOURCES = [
  'Instagram', 'Instagram story', 'Google search', 'Google profile', 'Website', 'Word of mouth', 'Past client',
]

const input: React.CSSProperties = {
  width: '100%', background: 'transparent', border: 'none',
  borderBottom: '1px solid var(--border-emphasis)', color: 'var(--fg)',
  fontFamily: 'Jost, sans-serif', fontSize: 16, fontWeight: 300, padding: '6px 0', outline: 'none',
}

function todayHK(): string {
  return new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10)
}

export default function LeadSheet({
  lead, sources, onClose,
}: { lead: StudioLead | null; sources: string[]; onClose: () => void }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [date, setDate] = useState(lead?.enquired_on ?? todayHK())
  const [source, setSource] = useState(lead?.source ?? '')
  const [service, setService] = useState(lead?.service ?? '')
  const [status, setStatus] = useState<LeadStatus>(lead?.status ?? 'new')
  const [value, setValue] = useState(lead?.value_hkd != null ? String(lead.value_hkd) : '')
  const [note, setNote] = useState(lead?.note ?? '')

  const suggestions = Array.from(new Set([...sources, ...DEFAULT_SOURCES]))

  function save() {
    setError(null)
    start(async () => {
      const r = await saveLead(lead?.id ?? null, {
        enquired_on: date,
        source, service, status,
        value_hkd: value.trim() === '' ? null : Math.max(0, Math.round(Number(value))),
        note,
      })
      if (r?.error) { setError(r.error); return }
      router.refresh()
      onClose()
    })
  }

  function remove() {
    if (!lead) return
    if (!confirm('Delete this enquiry? This cannot be undone.')) return
    start(async () => {
      const r = await deleteLead(lead.id)
      if (r?.error) { setError(r.error); return }
      router.refresh()
      onClose()
    })
  }

  return (
    <Sheet onClose={onClose}>
      <h3 style={{ fontFamily: 'Italiana, serif', fontSize: 28, fontWeight: 400, margin: '0 34px 6px 0' }}>
        {lead ? 'Edit enquiry' : 'Log an enquiry'}
      </h3>
      <p style={bodyCopy}>Log every real enquiry, booked or not. That is how you see which channel works.</p>

      <label style={{ display: 'block', marginBottom: 16 }}>
        <span style={{ ...label, display: 'block' }}>Date</span>
        <input type="date" value={date} onChange={e => setDate(e.target.value)} style={input} />
      </label>

      <label style={{ display: 'block', marginBottom: 16 }}>
        <span style={{ ...label, display: 'block' }}>Found me via</span>
        <input list="studio-sources" value={source} onChange={e => setSource(e.target.value)} placeholder="Instagram story" style={input} />
        <datalist id="studio-sources">
          {suggestions.map(s => <option key={s} value={s} />)}
        </datalist>
      </label>

      <label style={{ display: 'block', marginBottom: 16 }}>
        <span style={{ ...label, display: 'block' }}>Service</span>
        <input value={service} onChange={e => setService(e.target.value)} placeholder="Hong Kong portrait" style={input} />
      </label>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
        <label style={{ display: 'block', marginBottom: 16 }}>
          <span style={{ ...label, display: 'block' }}>Status</span>
          <select value={status} onChange={e => setStatus(e.target.value as LeadStatus)} style={input}>
            <option value="new">New</option>
            <option value="quoted">Quoted</option>
            <option value="booked">Booked</option>
            <option value="lost">No reply / lost</option>
          </select>
        </label>
        <label style={{ display: 'block', marginBottom: 16 }}>
          <span style={{ ...label, display: 'block' }}>Value (HKD)</span>
          <input type="number" inputMode="numeric" min={0} value={value} onChange={e => setValue(e.target.value)} style={input} />
        </label>
      </div>

      <label style={{ display: 'block', marginBottom: 16 }}>
        <span style={{ ...label, display: 'block' }}>Note</span>
        <input value={note} onChange={e => setNote(e.target.value)} style={input} />
      </label>

      {error && <p style={{ ...bodyCopy, color: '#BC3B3B' }}>{error}</p>}

      <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 8 }}>
        {lead && (
          <button onClick={remove} style={{ ...ghostBtn, border: 'none', padding: '11px 0', color: 'var(--fg-muted)' }}>
            Delete
          </button>
        )}
        <span style={{ flex: 1 }} />
        <button onClick={onClose} style={ghostBtn}>Cancel</button>
        <button onClick={save} disabled={pending} style={{ ...primaryBtn, opacity: pending ? 0.6 : 1 }}>
          {pending ? 'Saving…' : 'Save'}
        </button>
      </div>
    </Sheet>
  )
}

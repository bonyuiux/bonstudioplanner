import type { CadenceRule } from '@/lib/types'

/**
 * Studio tab helpers. Weeks run Monday to Sunday in Hong Kong time, so the
 * week boundary does not depend on where the server runs.
 */

const HK_OFFSET_MS = 8 * 60 * 60 * 1000
const MS_DAY = 86_400_000
export const MS_WEEK = 7 * MS_DAY

/** Monday 00:00 Hong Kong time of the week containing `now`, as a UTC Date. */
export function weekStart(now: Date): Date {
  const hk = new Date(now.getTime() + HK_OFFSET_MS)
  const day = (hk.getUTCDay() + 6) % 7            // 0 = Monday
  const mondayHk = Date.UTC(hk.getUTCFullYear(), hk.getUTCMonth(), hk.getUTCDate() - day)
  return new Date(mondayHk - HK_OFFSET_MS)
}

/** "7–13 December" for the week starting at `start`. */
export function weekLabel(start: Date): string {
  const hk = (d: Date) => new Date(d.getTime() + HK_OFFSET_MS)
  const a = hk(start)
  const b = hk(new Date(start.getTime() + 6 * MS_DAY))
  const month = (d: Date) => d.toLocaleString('en-GB', { month: 'long', timeZone: 'UTC' })
  return a.getUTCMonth() === b.getUTCMonth()
    ? `${a.getUTCDate()}–${b.getUTCDate()} ${month(b)}`
    : `${a.getUTCDate()} ${month(a)} – ${b.getUTCDate()} ${month(b)}`
}

/** ISO week number, for the "Week 50" line. */
export function isoWeek(start: Date): number {
  const d = new Date(start.getTime() + HK_OFFSET_MS)
  // Thursday of this week decides the year; count weeks from that year's 1 Jan.
  const thursday = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 3 - ((d.getUTCDay() + 6) % 7))
  const jan1 = Date.UTC(new Date(thursday).getUTCFullYear(), 0, 1)
  return 1 + Math.floor((thursday - jan1) / MS_WEEK)
}

/** How many completions a rule asks for in one week. */
export function weeklyTarget(rule: Pick<CadenceRule, 'frequency_type' | 'frequency_value'>): number {
  switch (rule.frequency_type) {
    case 'per_week':      return Math.max(1, rule.frequency_value)
    case 'every_n_days':  return Math.max(1, Math.floor(7 / Math.max(1, rule.frequency_value)))
    case 'weekly_on_day': return 1
  }
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export function ruleMeta(rule: Pick<CadenceRule, 'frequency_type' | 'frequency_value'>): string {
  switch (rule.frequency_type) {
    case 'per_week':      return `${rule.frequency_value}× a week`
    case 'every_n_days':  return rule.frequency_value === 1 ? 'Daily' : `Every ${rule.frequency_value} days`
    case 'weekly_on_day': return `Every ${DAYS[rule.frequency_value] ?? ''}`
  }
}

export interface Completion { cadence_rule_id: string; completed_at: string }

/**
 * Consecutive weeks, counting back from last week, in which every rule that
 * existed by the end of that week met its target. The current week adds one
 * more once it is complete.
 */
export function computeStreak(
  rules: CadenceRule[],
  completions: Completion[],
  now: Date,
  maxWeeks = 52,
): { streak: number; history: boolean[] } {
  const thisWeek = weekStart(now).getTime()

  const weekDone = (start: number) => {
    const end = start + MS_WEEK
    const live = rules.filter(r => new Date(r.created_at).getTime() < end)
    if (live.length === 0) return false
    return live.every(r => {
      const n = completions.filter(c => {
        if (c.cadence_rule_id !== r.id) return false
        const t = new Date(c.completed_at).getTime()
        return t >= start && t < end
      }).length
      return n >= weeklyTarget(r)
    })
  }

  let streak = 0
  for (let i = 1; i <= maxWeeks; i++) {
    if (!weekDone(thisWeek - i * MS_WEEK)) break
    streak++
  }
  const currentDone = weekDone(thisWeek)
  if (currentDone) streak++

  // Last eight weeks, oldest first, the current week last.
  const history: boolean[] = []
  for (let i = 7; i >= 0; i--) history.push(weekDone(thisWeek - i * MS_WEEK))

  return { streak, history }
}

/** First day of the month, YYYY-MM-01, in Hong Kong time, `offset` months from now. */
export function monthKey(now: Date, offset = 0): string {
  const hk = new Date(now.getTime() + HK_OFFSET_MS)
  const d = new Date(Date.UTC(hk.getUTCFullYear(), hk.getUTCMonth() + offset, 1))
  return d.toISOString().slice(0, 10)
}

export function monthName(key: string): string {
  return new Date(key + 'T00:00:00Z').toLocaleString('en-GB', { month: 'long', timeZone: 'UTC' })
}

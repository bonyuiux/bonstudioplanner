import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import StudioClient, { type WeekRow } from '@/components/studio/StudioClient'
import {
  weekStart, weekLabel, isoWeek, weeklyTarget, ruleMeta, computeStreak, monthKey, MS_WEEK,
  type Completion,
} from '@/lib/studio'
import type {
  CadenceRule, Category, PhaseWithMilestones, StudioLead, StudioMetrics,
} from '@/lib/types'

export default async function StudioPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const now = new Date()
  const start = weekStart(now)

  const { data: cats } = await supabase
    .from('categories').select('*').eq('studio', true).limit(1)
  const studio = (cats as Category[] | null)?.[0] ?? null

  if (!studio) {
    return <StudioClient empty />
  }

  const since = new Date(start.getTime() - 52 * MS_WEEK).toISOString()

  const [{ data: rules }, { data: completions }, { data: phases }, { data: metrics }, { data: leads }] =
    await Promise.all([
      supabase.from('cadence_rules').select('*')
        .eq('category_id', studio.id).eq('active', true)
        .order('created_at', { ascending: true }),
      supabase.from('tasks').select('cadence_rule_id, completed_at')
        .eq('category_id', studio.id).eq('status', 'done')
        .not('cadence_rule_id', 'is', null)
        .gte('completed_at', since),
      studio.area_id
        ? supabase.from('phases').select('*, phase_milestones(*)')
            .eq('area_id', studio.area_id).is('ended_at', null).limit(1)
        : Promise.resolve({ data: [] }),
      supabase.from('studio_metrics').select('*')
        .order('month', { ascending: false }).limit(24),
      supabase.from('studio_leads').select('*')
        .order('enquired_on', { ascending: false })
        .order('created_at', { ascending: false }),
    ])

  const ruleList = (rules as CadenceRule[]) ?? []
  const doneList = (completions as Completion[]) ?? []
  const thisWeek = start.getTime()

  const week: WeekRow[] = ruleList.map(r => ({
    id: r.id,
    title: r.template_title,
    meta: ruleMeta(r),
    target: weeklyTarget(r),
    done: doneList.filter(c =>
      c.cadence_rule_id === r.id && new Date(c.completed_at).getTime() >= thisWeek,
    ).length,
  }))

  const { streak, history } = computeStreak(ruleList, doneList, now)

  const phase = ((phases as PhaseWithMilestones[] | null) ?? [])[0] ?? null
  const milestones = phase
    ? [...(phase.phase_milestones ?? [])].sort((a, b) => a.sort_order - b.sort_order)
    : []

  return (
    <StudioClient
      studioName={studio.name}
      weekNumber={isoWeek(start)}
      weekText={weekLabel(start)}
      week={week}
      streak={streak}
      history={history}
      phaseTitle={phase?.title ?? null}
      milestones={milestones}
      metrics={(metrics as StudioMetrics[]) ?? []}
      leads={(leads as StudioLead[]) ?? []}
      lastMonth={monthKey(now, -1)}
      thisMonth={monthKey(now, 0)}
    />
  )
}

'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { weekStart } from '@/lib/studio'
import type { LeadStatus } from '@/lib/types'

async function auth() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  return { supabase, user }
}

function touch() {
  revalidatePath('/studio')
  revalidatePath('/board')
  revalidatePath('/today')
}

/**
 * Counts one completion of a cadence rule for this week. Completes the rule's
 * open task when there is one (exactly what ticking it on the Board does),
 * otherwise records a completed task so the count still shows in the Log.
 */
export async function tickRule(ruleId: string) {
  const { supabase, user } = await auth()
  if (!user) return { error: 'Unauthorized' }

  const { data: rule, error: ruleErr } = await supabase
    .from('cadence_rules').select('id, category_id, template_title')
    .eq('id', ruleId).eq('user_id', user.id).single()
  if (ruleErr || !rule) return { error: ruleErr?.message ?? 'Rule not found' }

  const completedAt = new Date().toISOString()

  const { data: open } = await supabase
    .from('tasks').select('id')
    .eq('cadence_rule_id', ruleId).eq('user_id', user.id)
    .in('status', ['todo', 'in_progress'])
    .order('due_at', { ascending: true })
    .limit(1)

  if (open && open.length) {
    const { error } = await supabase.from('tasks')
      .update({ status: 'done', completed_at: completedAt })
      .eq('id', open[0].id).eq('user_id', user.id)
    if (error) return { error: error.message }
  } else {
    const { error } = await supabase.from('tasks').insert({
      user_id: user.id,
      category_id: rule.category_id,
      title: rule.template_title,
      task_type: 'cadence',
      cadence_rule_id: ruleId,
      status: 'done',
      completed_at: completedAt,
    })
    if (error) return { error: error.message }
  }

  await supabase.from('cadence_rules')
    .update({ last_completed_at: completedAt })
    .eq('id', ruleId).eq('user_id', user.id)

  touch()
  return {}
}

/** Takes back this week's most recent completion of a rule. */
export async function untickRule(ruleId: string) {
  const { supabase, user } = await auth()
  if (!user) return { error: 'Unauthorized' }

  const since = weekStart(new Date()).toISOString()

  const { data: last, error } = await supabase
    .from('tasks').select('id')
    .eq('cadence_rule_id', ruleId).eq('user_id', user.id)
    .eq('status', 'done').gte('completed_at', since)
    .order('completed_at', { ascending: false })
    .limit(1)
  if (error) return { error: error.message }
  if (!last || !last.length) return {}

  // If a newer task was spawned after that completion, the reopened one
  // replaces it, so the Board never shows the same job twice.
  const { data: spawned } = await supabase
    .from('tasks').select('id')
    .eq('cadence_rule_id', ruleId).eq('user_id', user.id)
    .in('status', ['todo', 'in_progress'])
  if (spawned && spawned.length) {
    await supabase.from('tasks').delete()
      .in('id', spawned.map(s => s.id)).eq('user_id', user.id)
  }

  const { error: reopenErr } = await supabase.from('tasks')
    .update({ status: 'todo', completed_at: null })
    .eq('id', last[0].id).eq('user_id', user.id)
  if (reopenErr) return { error: reopenErr.message }

  const { data: prev } = await supabase
    .from('tasks').select('completed_at')
    .eq('cadence_rule_id', ruleId).eq('user_id', user.id).eq('status', 'done')
    .order('completed_at', { ascending: false }).limit(1)
  await supabase.from('cadence_rules')
    .update({ last_completed_at: prev?.[0]?.completed_at ?? null })
    .eq('id', ruleId).eq('user_id', user.id)

  touch()
  return {}
}

export interface MetricsInput {
  ig_followers: number | null
  ig_reach: number | null
  site_visitors: number | null
  whatsapp_clicks: number | null
  gbp_views: number | null
  google_reviews: number | null
}

export async function saveMetrics(month: string, values: MetricsInput) {
  const { supabase, user } = await auth()
  if (!user) return { error: 'Unauthorized' }
  if (!/^\d{4}-\d{2}-01$/.test(month)) return { error: 'Bad month' }

  const { error } = await supabase.from('studio_metrics').upsert(
    { user_id: user.id, month, ...values, updated_at: new Date().toISOString() },
    { onConflict: 'user_id,month' },
  )
  if (error) return { error: error.message }
  revalidatePath('/studio')
  return {}
}

export interface LeadInput {
  enquired_on: string
  source: string
  service: string
  status: LeadStatus
  value_hkd: number | null
  note: string | null
}

export async function saveLead(id: string | null, data: LeadInput) {
  const { supabase, user } = await auth()
  if (!user) return { error: 'Unauthorized' }

  const row = {
    enquired_on: data.enquired_on,
    source: data.source.trim(),
    service: data.service.trim(),
    status: data.status,
    value_hkd: data.value_hkd,
    note: data.note?.trim() || null,
  }

  const { error } = id
    ? await supabase.from('studio_leads').update(row).eq('id', id).eq('user_id', user.id)
    : await supabase.from('studio_leads').insert({ ...row, user_id: user.id })

  if (error) return { error: error.message }
  revalidatePath('/studio')
  return {}
}

export async function setLeadStatus(id: string, status: LeadStatus) {
  const { supabase, user } = await auth()
  if (!user) return { error: 'Unauthorized' }
  const { error } = await supabase.from('studio_leads')
    .update({ status }).eq('id', id).eq('user_id', user.id)
  if (error) return { error: error.message }
  revalidatePath('/studio')
  return {}
}

export async function deleteLead(id: string) {
  const { supabase, user } = await auth()
  if (!user) return { error: 'Unauthorized' }
  const { error } = await supabase.from('studio_leads')
    .delete().eq('id', id).eq('user_id', user.id)
  if (error) return { error: error.message }
  revalidatePath('/studio')
  return {}
}

/** Ticks a milestone on the Studio timeline (same row the Overview edits). */
export async function toggleStudioMilestone(id: string, done: boolean) {
  const { supabase, user } = await auth()
  if (!user) return { error: 'Unauthorized' }
  const { error } = await supabase.from('phase_milestones').update({ done }).eq('id', id)
  if (error) return { error: error.message }
  revalidatePath('/studio')
  revalidatePath('/overview')
  return {}
}

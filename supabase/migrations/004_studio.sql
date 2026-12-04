-- BonPlanner — migration 004
-- The Studio tab: a weekly cockpit for one category (the photography studio).
--
-- Additive only. One new flag on categories, one new nullable column on
-- phase_milestones, two new tables. No existing row is changed by this file.

-- ─── categories.studio ────────────────────────────────────────────────────────
-- The Studio tab reads the cadence rules of the category flagged here, and the
-- open phase of that category's area. Set it on one category.
alter table categories
  add column if not exists studio boolean not null default false;

-- ─── phase_milestones.target ──────────────────────────────────────────────────
-- Free text such as "January" or "Feb – Mar", shown on the Studio timeline.
alter table phase_milestones
  add column if not exists target text;

-- ─── studio_metrics: one row per month ────────────────────────────────────────
create table if not exists studio_metrics (
  id               uuid primary key default uuid_generate_v4(),
  user_id          uuid not null references auth.users(id) on delete cascade,
  month            date not null,          -- first day of the month
  ig_followers     int,
  ig_reach         int,                    -- Instagram reach, last 28 days
  site_visitors    int,                    -- Google Analytics active users
  whatsapp_clicks  int,                    -- Google Analytics whatsapp_click events
  gbp_views        int,                    -- Google Business Profile views
  google_reviews   int,                    -- total review count
  updated_at       timestamptz not null default now(),
  unique (user_id, month)
);

alter table studio_metrics enable row level security;

do $$ begin
  create policy "studio_metrics: own rows" on studio_metrics
    using (user_id = auth.uid())
    with check (user_id = auth.uid());
exception when duplicate_object then null; end $$;

-- ─── studio_leads: the enquiry log ────────────────────────────────────────────
create table if not exists studio_leads (
  id           uuid primary key default uuid_generate_v4(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  enquired_on  date not null default current_date,
  source       text not null default '',   -- "Instagram story", "Google profile"…
  service      text not null default '',
  status       text not null default 'new'
               check (status in ('new', 'quoted', 'booked', 'lost')),
  value_hkd    int,
  note         text,
  created_at   timestamptz not null default now()
);

alter table studio_leads enable row level security;

do $$ begin
  create policy "studio_leads: own rows" on studio_leads
    using (user_id = auth.uid())
    with check (user_id = auth.uid());
exception when duplicate_object then null; end $$;

create index if not exists idx_studio_leads_user_date
  on studio_leads(user_id, enquired_on desc);

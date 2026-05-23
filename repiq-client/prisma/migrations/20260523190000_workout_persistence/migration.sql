create extension if not exists "pgcrypto";

create table if not exists public.users_profile (
  id uuid primary key default gen_random_uuid(),
  clerk_user_id text not null unique,
  display_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  clerk_user_id text not null,
  exercise_type text not null check (exercise_type in ('squat', 'pushup')),
  target_reps int not null check (target_reps > 0),
  status text not null default 'in_progress' check (status in ('in_progress', 'completed', 'abandoned', 'failed')),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  device_info jsonb not null default '{}'::jsonb,
  summary_cache jsonb not null default '{}'::jsonb,
  ai_summary_text text,
  ai_summary_model text,
  ai_summary_generated_at timestamptz,
  ai_summary_input_version text default 'v1',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.session_reps (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.workout_sessions(id) on delete cascade,
  clerk_user_id text not null,
  rep_index int not null check (rep_index > 0),
  prediction text not null check (prediction in ('correct', 'incorrect', 'unknown')),
  confidence numeric(5,2),
  suggestion text,
  rep_duration_ms int,
  primary_angle_min numeric(6,2),
  primary_angle_max numeric(6,2),
  secondary_angle_min numeric(6,2),
  secondary_angle_max numeric(6,2),
  feature_vector double precision[] not null default array[]::double precision[],
  created_at timestamptz not null default now(),
  unique (session_id, rep_index)
);

create table if not exists public.rep_frame_metrics (
  id bigserial primary key,
  session_id uuid not null references public.workout_sessions(id) on delete cascade,
  clerk_user_id text not null,
  rep_index int,
  ts_offset_ms int not null check (ts_offset_ms >= 0),
  primary_angle numeric(6,2) not null,
  secondary_angle numeric(6,2) not null,
  phase text not null check (phase in ('eccentric', 'bottom', 'concentric', 'lockout', 'unknown')),
  landmark_quality numeric(4,3),
  created_at timestamptz not null default now(),
  unique (session_id, rep_index, ts_offset_ms)
);

create table if not exists public.coaching_events (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.workout_sessions(id) on delete cascade,
  clerk_user_id text not null,
  rep_index int,
  cue_text text not null,
  cue_source text not null check (cue_source in ('model', 'heuristic', 'manual')),
  tts_provider text not null check (tts_provider in ('kokoro_local', 'murf_api')),
  played_at_ms int,
  created_at timestamptz not null default now()
);

create table if not exists public.rep_media_assets (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.workout_sessions(id) on delete cascade,
  clerk_user_id text not null,
  rep_index int,
  provider text not null default 'cloudinary',
  public_id text not null,
  secure_url text not null,
  duration_ms int,
  bytes int,
  mime_type text,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.session_analytics (
  session_id uuid primary key references public.workout_sessions(id) on delete cascade,
  clerk_user_id text not null,
  correct_reps int not null default 0,
  incorrect_reps int not null default 0,
  unknown_reps int not null default 0,
  total_analyzed_reps int not null default 0,
  correctness_rate numeric(6,4) not null default 0,
  avg_confidence numeric(6,2) not null default 0,
  dominant_error_type text,
  form_score numeric(6,2) not null default 0,
  updated_at timestamptz not null default now()
);

create index if not exists idx_workout_sessions_user_created
  on public.workout_sessions(clerk_user_id, created_at desc);

create index if not exists idx_session_reps_session_rep
  on public.session_reps(session_id, rep_index);

create index if not exists idx_rep_frame_metrics_session_ts
  on public.rep_frame_metrics(session_id, ts_offset_ms);

create index if not exists idx_rep_frame_metrics_user_created
  on public.rep_frame_metrics(clerk_user_id, created_at desc);

create index if not exists idx_coaching_events_session_created
  on public.coaching_events(session_id, created_at);

create index if not exists idx_rep_media_assets_session_created
  on public.rep_media_assets(session_id, created_at);

alter table public.users_profile enable row level security;
alter table public.workout_sessions enable row level security;
alter table public.session_reps enable row level security;
alter table public.rep_frame_metrics enable row level security;
alter table public.coaching_events enable row level security;
alter table public.rep_media_assets enable row level security;
alter table public.session_analytics enable row level security;

drop policy if exists users_profile_owner_select on public.users_profile;
drop policy if exists users_profile_owner_insert on public.users_profile;
drop policy if exists users_profile_owner_update on public.users_profile;
drop policy if exists workout_sessions_owner_all on public.workout_sessions;
drop policy if exists session_reps_owner_all on public.session_reps;
drop policy if exists rep_frame_metrics_owner_all on public.rep_frame_metrics;
drop policy if exists coaching_events_owner_all on public.coaching_events;
drop policy if exists rep_media_assets_owner_all on public.rep_media_assets;
drop policy if exists session_analytics_owner_all on public.session_analytics;

create policy users_profile_owner_select on public.users_profile
  for select to authenticated using ((auth.jwt() ->> 'sub') = clerk_user_id);

create policy users_profile_owner_insert on public.users_profile
  for insert to authenticated with check ((auth.jwt() ->> 'sub') = clerk_user_id);

create policy users_profile_owner_update on public.users_profile
  for update to authenticated
  using ((auth.jwt() ->> 'sub') = clerk_user_id)
  with check ((auth.jwt() ->> 'sub') = clerk_user_id);

create policy workout_sessions_owner_all on public.workout_sessions
  for all to authenticated
  using ((auth.jwt() ->> 'sub') = clerk_user_id)
  with check ((auth.jwt() ->> 'sub') = clerk_user_id);

create policy session_reps_owner_all on public.session_reps
  for all to authenticated
  using ((auth.jwt() ->> 'sub') = clerk_user_id)
  with check ((auth.jwt() ->> 'sub') = clerk_user_id);

create policy rep_frame_metrics_owner_all on public.rep_frame_metrics
  for all to authenticated
  using ((auth.jwt() ->> 'sub') = clerk_user_id)
  with check ((auth.jwt() ->> 'sub') = clerk_user_id);

create policy coaching_events_owner_all on public.coaching_events
  for all to authenticated
  using ((auth.jwt() ->> 'sub') = clerk_user_id)
  with check ((auth.jwt() ->> 'sub') = clerk_user_id);

create policy rep_media_assets_owner_all on public.rep_media_assets
  for all to authenticated
  using ((auth.jwt() ->> 'sub') = clerk_user_id)
  with check ((auth.jwt() ->> 'sub') = clerk_user_id);

create policy session_analytics_owner_all on public.session_analytics
  for all to authenticated
  using ((auth.jwt() ->> 'sub') = clerk_user_id)
  with check ((auth.jwt() ->> 'sub') = clerk_user_id);

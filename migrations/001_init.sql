create table if not exists tasks (
  id text primary key,
  scope text not null default 'production',
  title text not null,
  assignee text,
  property_area text,
  status text not null default 'Open',
  due_date date,
  notes text not null default '',
  updated_by text not null default '',
  last_updated timestamptz,
  last_updated_label text,
  done boolean not null default false,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists tasks_scope_archived_idx on tasks (scope, archived);
create index if not exists tasks_scope_assignee_idx on tasks (scope, assignee);

create table if not exists sync_meta (
  scope text primary key,
  last_pull_at timestamptz,
  last_push_at timestamptz,
  last_error text,
  last_direction text
);

insert into tasks (
  id, scope, title, assignee, property_area, status, due_date, notes,
  updated_by, last_updated, last_updated_label, done, archived
) values
  (
    'seed-running-production',
    'production',
    'lets see if this works',
    null,
    null,
    'Open',
    null,
    '',
    'Frank',
    timestamptz '2026-12-21 14:27:00+00',
    '2026-12-21 09:27 ET',
    false,
    false
  ),
  (
    'seed-closed-production',
    'production',
    'try now',
    'David',
    'Kirby',
    'Closed',
    null,
    '',
    'Frank',
    null,
    'Frank',
    true,
    true
  ),
  (
    'seed-running-preview',
    'preview',
    'lets see if this works',
    null,
    null,
    'Open',
    null,
    '',
    'Frank',
    timestamptz '2026-12-21 14:27:00+00',
    '2026-12-21 09:27 ET',
    false,
    false
  ),
  (
    'seed-closed-preview',
    'preview',
    'try now',
    'David',
    'Kirby',
    'Closed',
    null,
    '',
    'Frank',
    null,
    'Frank',
    true,
    true
  )
on conflict (id) do nothing;

insert into sync_meta (scope) values ('production'), ('preview')
on conflict (scope) do nothing;

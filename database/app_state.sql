create table if not exists app_state (
  state_key text primary key,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

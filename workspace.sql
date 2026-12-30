begin;
create table if not exists public.swiftship_workspaces (
 id uuid primary key default gen_random_uuid(),
 workspace_name text not null unique,
 snapshot text not null,
 version bigint not null default 1,
 created_at timestamptz default now(),
 updated_at timestamptz default now()
);
alter table public.swiftship_workspaces enable row level security;
revoke all on public.swiftship_workspaces from public,anon,authenticated;
grant select,insert,update on public.swiftship_workspaces to service_role;
commit;

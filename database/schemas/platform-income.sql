-- Company income entries for the admin Economy graph.
-- Safe to re-run. Does not change existing tables.

create table if not exists public.platform_income (
    id uuid primary key default gen_random_uuid(),
    amount integer not null check (amount > 0),
    received_on date not null default current_date,
    note text,
    created_by uuid references auth.users(id) on delete set null,
    created_at timestamptz not null default now()
);

create index if not exists platform_income_received_on_idx
    on public.platform_income (received_on, created_at);

alter table public.platform_income enable row level security;

drop policy if exists "Admins can manage platform income" on public.platform_income;

create policy "Admins can manage platform income"
    on public.platform_income
    for all
    to authenticated
    using ((select public.is_admin()))
    with check ((select public.is_admin()));

grant select, insert, update, delete on public.platform_income to authenticated;
revoke all on public.platform_income from anon;

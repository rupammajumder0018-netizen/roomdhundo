-- Cleaning service requests from the public Cleaning tab.
-- Safe to re-run. Adds room count, total price, and the ₹100 advance
-- if an earlier version of this table is already in the database.

create table if not exists public.cleaning_requests (
    id uuid primary key default gen_random_uuid(),
    service text not null,
    slot_date date not null,
    slot_label text not null,
    location text not null,
    phone text not null,
    note text,
    status text not null default 'pending',
    room_count integer not null default 1,
    amount integer not null default 0,
    advance_amount integer not null default 100,
    created_by uuid references auth.users(id) on delete set null,
    created_at timestamptz not null default now()
);

alter table public.cleaning_requests
    add column if not exists room_count integer not null default 1;

alter table public.cleaning_requests
    add column if not exists amount integer;

alter table public.cleaning_requests
    add column if not exists advance_amount integer not null default 100;

update public.cleaning_requests
set
    room_count = greatest(coalesce(room_count, 1), 1),
    advance_amount = 100,
    amount = case service
        when 'deep_cleaning' then 549
        when 'house_cleaning' then 349 * greatest(coalesce(room_count, 1), 1)
        when 'toilet_cleaning' then 349
        when 'bathroom_cleaning' then 449
        when 'toilet_bathroom_cleaning' then 649
        else coalesce(amount, 0)
    end
where amount is null or amount = 0 or advance_amount is distinct from 100;

alter table public.cleaning_requests
    alter column amount set not null;

alter table public.cleaning_requests drop constraint if exists cleaning_requests_service_check;
alter table public.cleaning_requests
    add constraint cleaning_requests_service_check
    check (service in (
        'deep_cleaning',
        'house_cleaning',
        'toilet_cleaning',
        'bathroom_cleaning',
        'toilet_bathroom_cleaning'
    ));

alter table public.cleaning_requests drop constraint if exists cleaning_requests_price_check;
alter table public.cleaning_requests
    add constraint cleaning_requests_price_check
    check (
        advance_amount = 100
        and (
            (service = 'deep_cleaning' and room_count = 1 and amount = 549)
            or (service = 'house_cleaning' and room_count between 1 and 20 and amount = 349 * room_count)
            or (service = 'toilet_cleaning' and room_count = 1 and amount = 349)
            or (service = 'bathroom_cleaning' and room_count = 1 and amount = 449)
            or (service = 'toilet_bathroom_cleaning' and room_count = 1 and amount = 649)
        )
    );

alter table public.cleaning_requests drop constraint if exists cleaning_requests_slot_label_check;
alter table public.cleaning_requests
    add constraint cleaning_requests_slot_label_check
    check (slot_label in (
        '2:00 PM - 4:00 PM',
        '4:00 PM - 6:00 PM',
        '6:00 PM - 8:00 PM'
    ));

alter table public.cleaning_requests drop constraint if exists cleaning_requests_location_check;
alter table public.cleaning_requests
    add constraint cleaning_requests_location_check
    check (char_length(btrim(location)) between 3 and 240);

alter table public.cleaning_requests drop constraint if exists cleaning_requests_phone_check;
alter table public.cleaning_requests
    add constraint cleaning_requests_phone_check
    check (phone ~ '^[0-9]{10}$');

alter table public.cleaning_requests drop constraint if exists cleaning_requests_note_check;
alter table public.cleaning_requests
    add constraint cleaning_requests_note_check
    check (note is null or char_length(note) <= 500);

alter table public.cleaning_requests drop constraint if exists cleaning_requests_status_check;
alter table public.cleaning_requests
    add constraint cleaning_requests_status_check
    check (status in ('pending', 'approved', 'rejected'));

create index if not exists cleaning_requests_status_created_idx
    on public.cleaning_requests (status, created_at desc);

alter table public.cleaning_requests enable row level security;

drop policy if exists "Anyone can request cleaning" on public.cleaning_requests;
drop policy if exists "Admins can read cleaning requests" on public.cleaning_requests;
drop policy if exists "Admins can update cleaning requests" on public.cleaning_requests;

create policy "Anyone can request cleaning"
    on public.cleaning_requests
    for insert
    to anon, authenticated
    with check (
        status = 'pending'
        and slot_date >= current_date
        and (
            ((select auth.uid()) is null and created_by is null)
            or created_by = (select auth.uid())
        )
    );

create policy "Admins can read cleaning requests"
    on public.cleaning_requests
    for select
    to authenticated
    using ((select public.is_admin()));

create policy "Admins can update cleaning requests"
    on public.cleaning_requests
    for update
    to authenticated
    using ((select public.is_admin()))
    with check ((select public.is_admin()));

revoke all on public.cleaning_requests from anon, authenticated;
grant insert on public.cleaning_requests to anon, authenticated;
grant select, update on public.cleaning_requests to authenticated;

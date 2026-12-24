begin;
create schema if not exists dls_private;
revoke all on schema dls_private from public;
revoke all on schema dls_private from anon, authenticated;

create table if not exists dls_private.catalog (
    id text primary key,
    category text not null check (category in ('pharmacist','ward','specialty','workType','interventionType','classification','drugInfo','outcome')),
    code text not null,
    label text not null,
    active boolean not null default true,
    version integer not null default 1 check (version > 0),
    unique (category, code)
);

create table if not exists dls_private.criteria (
    id text primary key,
    code text not null unique,
    title text not null,
    group_name text not null default '',
    hint text not null default '',
    note text not null default '',
    allow_na boolean not null default false,
    star boolean not null default false,
    active boolean not null default true,
    version integer not null default 1 check (version > 0)
);

create table if not exists dls_private.assignments (
    id text primary key,
    category text not null check (category in ('ward','specialty')),
    pharmacist_category text not null default 'pharmacist' check (pharmacist_category = 'pharmacist'),
    pharmacist_code text not null,
    department_code text not null,
    active boolean not null default true,
    version integer not null default 1 check (version > 0),
    foreign key (pharmacist_category, pharmacist_code) references dls_private.catalog(category, code),
    foreign key (category, department_code) references dls_private.catalog(category, code),
    unique (category, pharmacist_code, department_code)
);

create table if not exists dls_private.records (
    id text primary key,
    kind text not null check (kind in ('intervention','activity','crossReview','prescription','counseling','checklist')),
    business_date date,
    period text not null check (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
    data jsonb not null check (jsonb_typeof(data) = 'object'),
    version integer not null default 1 check (version > 0),
    deleted boolean not null default false,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    created_by text not null,
    updated_by text not null,
    check ((kind = 'prescription' and business_date is null) or (kind <> 'prescription' and business_date is not null and period = to_char(business_date, 'YYYY-MM')))
);
create index if not exists records_kind_period_idx on dls_private.records (kind, period, business_date desc) where not deleted;
create index if not exists records_updated_idx on dls_private.records (updated_at desc);

create table if not exists dls_private.record_participants (
    record_id text not null references dls_private.records(id) on delete cascade,
    pharmacist_category text not null default 'pharmacist' check (pharmacist_category = 'pharmacist'),
    pharmacist_code text not null,
    position integer not null check (position >= 0),
    primary key (record_id, pharmacist_code),
    unique (record_id, position),
    foreign key (pharmacist_category, pharmacist_code) references dls_private.catalog(category, code)
);
create index if not exists record_participants_pharmacist_idx on dls_private.record_participants (pharmacist_code, record_id);

create table if not exists dls_private.attendance (
    id text primary key,
    pharmacist_category text not null default 'pharmacist' check (pharmacist_category = 'pharmacist'),
    pharmacist_code text not null,
    business_date date not null,
    value numeric(2,1) not null check (value in (0,0.5,1)),
    version integer not null default 1 check (version > 0),
    updated_by text not null,
    updated_at timestamptz not null default now(),
    foreign key (pharmacist_category, pharmacist_code) references dls_private.catalog(category, code),
    unique (pharmacist_code, business_date)
);

create table if not exists dls_private.metrics (
    id text primary key,
    kind text not null check (kind in ('patients','prescriptions')),
    department_category text generated always as (case when kind = 'patients' then 'ward'::text else 'specialty'::text end) stored,
    period text not null check (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
    department_code text not null,
    value integer not null check (value >= 0),
    version integer not null default 1 check (version > 0),
    updated_by text not null,
    updated_at timestamptz not null default now(),
    foreign key (department_category, department_code) references dls_private.catalog(category, code),
    unique (kind, period, department_code)
);
create index if not exists metrics_period_idx on dls_private.metrics (period, kind);

create table if not exists dls_private.events (
    revision bigint generated always as identity primary key,
    id uuid not null unique,
    actor text not null,
    created_at timestamptz not null default now(),
    operations jsonb not null check (jsonb_typeof(operations) = 'array')
);
create index if not exists events_created_idx on dls_private.events(created_at desc);

create table if not exists dls_private.media (
    id text primary key,
    owner_id text not null,
    mime_type text not null check (mime_type in ('image/jpeg','image/png')),
    content bytea not null check (octet_length(content) <= 5 * 1024 * 1024),
    created_at timestamptz not null default now()
);
create table if not exists dls_private.sheet_exports (
    id text primary key,
    source_revision bigint not null,
    status text not null check(status in ('running','succeeded','failed')),
    started_at timestamptz not null default now(),
    finished_at timestamptz,
    error_code text
);
revoke all on all tables in schema dls_private from public, anon, authenticated;
revoke all on all sequences in schema dls_private from public, anon, authenticated;
commit;

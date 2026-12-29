begin;
create table if not exists dls_private.support_tickets (
    id bigint generated always as identity primary key,
    requester_id uuid not null references dls_private.users(id),
    requester_name text not null,
    title text not null check (length(title) between 1 and 160),
    description text not null check (length(description) between 1 and 10000),
    category text not null check (category in ('bug','access','data','feature','other')),
    priority text not null check (priority in ('low','normal','high','urgent')),
    module text not null default '',
    status text not null default 'new' check (status in ('new','in_progress','waiting','resolved','closed')),
    assignee_id uuid references dls_private.users(id),
    assignee_name text not null default '',
    created_at text not null,
    updated_at text not null,
    version integer not null default 1 check (version > 0)
);
create index if not exists support_tickets_requester_idx on dls_private.support_tickets(requester_id,updated_at desc);
create index if not exists support_tickets_queue_idx on dls_private.support_tickets(status,updated_at desc);
create table if not exists dls_private.support_ticket_entries (
    id bigint generated always as identity primary key,
    ticket_id bigint not null references dls_private.support_tickets(id) on delete cascade,
    actor_id uuid not null references dls_private.users(id),
    actor_name text not null,
    kind text not null check (kind in ('created','comment','updated','attachment')),
    body text not null default '',
    details text not null default '{}',
    created_at text not null
);
create index if not exists support_entries_ticket_idx on dls_private.support_ticket_entries(ticket_id,id);
create table if not exists dls_private.support_ticket_attachments (
    id uuid primary key,
    ticket_id bigint not null references dls_private.support_tickets(id) on delete cascade,
    uploader_id uuid not null references dls_private.users(id),
    name text not null,
    mime_type text not null check (mime_type in ('image/png','image/jpeg')),
    content bytea not null check (octet_length(content) between 12 and 5242880),
    created_at text not null
);
create index if not exists support_attachments_ticket_idx on dls_private.support_ticket_attachments(ticket_id);
revoke all on dls_private.support_tickets,dls_private.support_ticket_entries,dls_private.support_ticket_attachments from public,anon,authenticated;
revoke all on sequence dls_private.support_tickets_id_seq,dls_private.support_ticket_entries_id_seq from public,anon,authenticated;
commit;

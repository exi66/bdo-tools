-- Rights as in Laravel: a permission is a slug the code checks, a role is a named set of them, users have roles.
-- The slugs are listed in src/auth/permissions.ts. The role "admin" has every one of them without rows here,
-- as do the users of ADMIN_DISCORD_IDS.
create table auth.role (
  slug       text primary key check (slug ~ '^[a-z0-9-]{1,32}$'),
  name       text not null check (name <> ''),
  created_at timestamptz not null default now()
);

create table auth.role_permission (
  role       text not null references auth.role on delete cascade,
  permission text not null,
  primary key (role, permission)
);

create table auth.user_role (
  user_id text not null references auth."user" on delete cascade,
  role    text not null references auth.role on delete cascade,
  primary key (user_id, role)
);

insert into auth.role (slug, name) values ('admin', 'Admin'), ('cartographer', 'Cartographer');
insert into auth.role_permission (role, permission) values ('cartographer', 'maps.create');

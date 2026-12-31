-- Accounts of the site and their links to players. Nothing here is exposed through PostgREST:
-- only the auth service reads and writes it.
create schema auth;

-- The first four tables are Better Auth's own, as its migration generator prints them.
create table auth."user" ("id" text not null primary key, "name" text not null, "email" text not null unique, "emailVerified" boolean not null, "image" text, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz default CURRENT_TIMESTAMP not null, "username" text);
create table auth."session" ("id" text not null primary key, "expiresAt" timestamptz not null, "token" text not null unique, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz not null, "ipAddress" text, "userAgent" text, "userId" text not null references auth."user" ("id") on delete cascade);
create table auth."account" ("id" text not null primary key, "accountId" text not null, "providerId" text not null, "userId" text not null references auth."user" ("id") on delete cascade, "accessToken" text, "refreshToken" text, "idToken" text, "accessTokenExpiresAt" timestamptz, "refreshTokenExpiresAt" timestamptz, "scope" text, "password" text, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz not null);
create table auth."verification" ("id" text not null primary key, "identifier" text not null, "value" text not null, "expiresAt" timestamptz not null, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz default CURRENT_TIMESTAMP not null);
create index "session_userId_idx" on auth."session" ("userId");
create index "account_userId_idx" on auth."account" ("userId");
create index "verification_identifier_idx" on auth."verification" ("identifier");

-- A user's claim to be a player, one per region. It counts once a moderator has confirmed it.
create table auth.link (
  user_id     text not null references auth."user" on delete cascade,
  region_id   smallint not null references private.region,
  player_id   bigint not null references private.player,
  created_at  timestamptz not null default now(),
  verified_at timestamptz,
  primary key (user_id, region_id)
);
-- Anyone may claim a player, only one user can be confirmed as that player.
create unique index on auth.link (player_id) where verified_at is not null;

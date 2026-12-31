-- Users who do not want the bot to name their player to those who mention them.
create table auth.discord_hidden (
  user_id text primary key references auth."user" on delete cascade
);

-- The bot is Umaru now: its tables and the permission to speak through it.
alter schema shiel rename to umaru;
update auth.role_permission set permission = 'umaru.say' where permission = 'shiel.say';

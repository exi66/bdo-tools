-- Everybody signed in may keep maps now; the permission only gives more space for them.
update auth.role_permission set permission = 'maps.extra' where permission = 'maps.create';

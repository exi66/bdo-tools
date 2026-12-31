import type { z } from 'zod';
import type { Permission } from './api/schemas';

type Slug = z.infer<typeof Permission>;

/** The rights that have something on the admin page. */
export const ADMIN_PAGE: Slug[] = ['links.manage', 'seasons.manage', 'roles.manage'];

export const hasAdminPage = (permissions: Slug[]) => ADMIN_PAGE.some((permission) => permissions.includes(permission));

import { Link } from '@/components/link';
import { Fragment } from 'react';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';

/** The way to the current page; the last item is the page itself. */
export function Crumbs({ items }: { items: { label: string; href?: string }[] }) {
  return (
    // As far from the header of the site as the title of the other pages.
    <Breadcrumb className="pt-6">
      {/* Family names are shown as written, so no upper case. */}
      <BreadcrumbList className="normal-case">
        {items.map((item, i) => (
          <Fragment key={i}>
            {i > 0 && <BreadcrumbSeparator />}
            <BreadcrumbItem>
              {item.href ? (
                <BreadcrumbLink render={<Link href={item.href} />}>{item.label}</BreadcrumbLink>
              ) : (
                <BreadcrumbPage>{item.label}</BreadcrumbPage>
              )}
            </BreadcrumbItem>
          </Fragment>
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  );
}

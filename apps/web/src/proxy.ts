import { NextResponse, type NextRequest } from 'next/server';
import { DEFAULT_LANGUAGE, isLanguage, LANGUAGE_HEADER, LANGUAGE_KEY, languagePath } from '@/lib/i18n';
import { isMapPage, withMapId } from '@/lib/map-path';
import { configuredRegions, REGION_KEY } from '@/lib/region';

/** Pages that need a region in their address and have none. */
const NO_REGION = /^\/(?:ru|en)\/(solare|sieges)(\/classes|\/me)?\/?$/;

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const to = (path: string) => NextResponse.redirect(new URL(path + search, request.url));
  const bare = NO_REGION.exec(pathname);
  if (bare) {
    const regions = configuredRegions();
    const saved = request.cookies.get(REGION_KEY)?.value;
    const region = regions.find((r) => r === saved) ?? regions[0]!;
    return to(pathname.replace(/\/(solare|sieges)/, `/$1/${region.toLowerCase()}`));
  }
  const lng = pathname.split('/')[1];
  // Links to a map that were sent while its id was in the query.
  const map = request.nextUrl.searchParams.get('map');
  if (map && /^\w+$/.test(map) && isLanguage(lng) && isMapPage(pathname)) {
    return NextResponse.redirect(new URL(withMapId(pathname, map), request.url));
  }
  if (isLanguage(lng)) {
    const headers = new Headers(request.headers);
    headers.set(LANGUAGE_HEADER, lng);
    return NextResponse.next({ request: { headers } });
  }
  const saved = request.cookies.get(LANGUAGE_KEY)?.value;
  const preferred = request.headers.get('accept-language')?.slice(0, 2);
  const chosen = [saved, preferred].find(isLanguage) ?? DEFAULT_LANGUAGE;
  return to(languagePath(chosen, pathname));
}

// Not the framework's own files and not files of public/.
export const config = { matcher: ['/((?!_next/|.*\\.).*)'] };

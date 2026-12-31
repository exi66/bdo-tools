// Match details are only answered when the request has the blackdesert<locale>=<value> cookie.
// It is not a login: any non-empty value is accepted, only the name differs by locale.
const VALUE = 'MjEyMzJmMjk3YTU3YTVhNzQzODk0YTBlNGE4MDFmYzM=';

const LOCALES: Record<string, string> = {
  EU: 'en-us',
  NA: 'en-us',
  RU: 'ru-ru',
};

/** Empty when there is no value or the region's locale is not listed. */
export function sessionCookie(region: string): string {
  const locale = LOCALES[region];
  return VALUE && locale ? `blackdesert${locale}=${VALUE}` : '';
}

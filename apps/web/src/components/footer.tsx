import Image from 'next/image';
import { getTranslation } from '@/lib/server';

const PROFILE = 'https://github.com/exi66';
const SOURCE = `${PROFILE}/bdo-tools`;

const link = (href: string, label: string) => (
  <a className="underline underline-offset-2" href={href}>
    {label}
  </a>
);

/** As on exi.moe: the stacked mark, who made the site and where its code is. */
export async function Footer() {
  const { t } = await getTranslation();
  return (
    <footer className="w-full border-t">
      <div className="mx-auto flex min-h-16 w-full items-center justify-center gap-4 px-4 py-3 text-sm text-muted-foreground sm:container sm:justify-between">
        <div className="flex items-center gap-3">
          <Image src="/brand/logo-stacked.svg" alt="" width={32} height={32} className="h-auto w-8 shrink-0" />
          <p className="text-center">
            {t('footer.builtBy')} {link(PROFILE, 'exi66')}. {t('footer.sourceCode')} {link(SOURCE, 'GitHub')}.
          </p>
        </div>
        <p className="max-md:hidden">&copy; {new Date().getFullYear()}</p>
      </div>
    </footer>
  );
}

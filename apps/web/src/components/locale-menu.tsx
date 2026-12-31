'use client';

import { useTranslation } from 'react-i18next';
import { Hint } from '@/components/hint';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { isLanguage, LANGUAGES, type Language } from '@/lib/i18n';

// Drawn here: Windows has no flag emoji and shows the two letters of the country instead.
const FLAGS: Record<Language, { name: string; flag: React.ReactNode }> = {
  ru: {
    name: 'Русский',
    flag: (
      <>
        <path fill="#fff" d="M0 0h60v13.3H0z" />
        <path fill="#0039a6" d="M0 13.3h60v13.4H0z" />
        <path fill="#d52b1e" d="M0 26.7h60V40H0z" />
      </>
    ),
  },
  en: {
    name: 'English',
    flag: (
      <>
        <path fill="#012169" d="M0 0h60v40H0z" />
        <path stroke="#fff" strokeWidth="8" d="m0 0 60 40M60 0 0 40" />
        <path stroke="#c8102e" strokeWidth="3" d="m0 0 60 40M60 0 0 40" />
        <path stroke="#fff" strokeWidth="13" d="M30 0v40M0 20h60" />
        <path stroke="#c8102e" strokeWidth="8" d="M30 0v40M0 20h60" />
      </>
    ),
  },
};

function Flag({ lng }: { lng: Language }) {
  return (
    <svg viewBox="0 0 60 40" aria-hidden className="h-3.5 w-5.25! shrink-0">
      {FLAGS[lng].flag}
    </svg>
  );
}

export function LanguageMenu({ lng, onChange }: { lng: Language; onChange: (lng: Language) => void }) {
  const { t } = useTranslation();
  return (
    <DropdownMenu modal={false}>
      <Hint label={t('language.label')}>
        <DropdownMenuTrigger
          render={<Button variant="ghost" size="icon" aria-label={`${t('language.label')}: ${FLAGS[lng].name}`} />}
        >
          <Flag lng={lng} />
        </DropdownMenuTrigger>
      </Hint>
      <DropdownMenuContent align="end" className="w-40">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{t('language.label')}</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={lng}
            onValueChange={(value) => {
              if (isLanguage(value)) onChange(value);
            }}
          >
            {LANGUAGES.map((language) => (
              <DropdownMenuRadioItem key={language} value={language}>
                <Flag lng={language} />
                {FLAGS[language].name}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

type RegionProps = { region: string; regions: string[]; onChange: (region: string) => void };

/** The game region whose data the site shows. */
export function RegionMenu({ region, regions, onChange }: RegionProps) {
  const { t } = useTranslation();
  if (regions.length < 2) return null;
  return (
    <DropdownMenu modal={false}>
      <Hint label={t('common.region')}>
        <DropdownMenuTrigger
          render={<Button variant="ghost" size="icon" aria-label={`${t('common.region')}: ${region}`} />}
        >
          {region}
        </DropdownMenuTrigger>
      </Hint>
      <DropdownMenuContent align="end" className="w-32">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{t('common.region')}</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={region} onValueChange={(value) => onChange(String(value))}>
            {regions.map((code) => (
              <DropdownMenuRadioItem key={code} value={code}>
                {code}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

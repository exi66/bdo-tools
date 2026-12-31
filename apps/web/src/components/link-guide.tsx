import { useTranslation } from 'react-i18next';

/** How a Discord user gets their player linked; `step` is the one to do now, counted from 0. */
export function LinkGuide({ step }: { step: number }) {
  const { t } = useTranslation();
  const steps = ['signIn', 'find', 'claim', 'wait'] as const;
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-medium">{t('guide.title')}</h2>
      <ol className="border bg-card">
        {steps.map((key, i) => (
          <li
            key={key}
            aria-current={i === step ? 'step' : undefined}
            className={`flex gap-3 border-b px-3 py-2.5 last:border-b-0 ${i === step ? 'bg-muted' : ''}`}
          >
            <span className="w-4 font-bold">{i + 1}</span>
            <span className={i < step ? 'text-muted-foreground line-through' : ''}>{t(`guide.${key}`)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

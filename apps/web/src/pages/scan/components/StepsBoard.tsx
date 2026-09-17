import { useTranslation } from 'react-i18next'
import { scanSteps } from '../config/scanTeaserConfig'

/** A proposed route sketch beside the coming-soon flow, rather than a working scanner. */
export function StepsBoard() {
  const { t } = useTranslation()

  return (
    <section className="mt-9 grid items-center gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16" data-testid="scan-steps">
      <div className="relative mx-auto w-[calc(100%-1rem)] max-w-md -rotate-2 border-2 border-foreground bg-card p-5 shadow-[6px_6px_0_0_var(--color-foreground)]">
        <svg viewBox="0 0 330 250" aria-hidden className="mx-auto w-full max-w-sm">
          <path d="M40 225V30H290V225Z" fill="none" className="stroke-border" strokeWidth="2" />
          <path d="M95 205L205 164 115 124 180 74 237 43" fill="none" className="stroke-accent" strokeWidth="3" strokeDasharray="6 7" />
          <g className="fill-accent">
            <ellipse cx="95" cy="205" rx="15" ry="9" />
            <ellipse cx="205" cy="164" rx="15" ry="9" />
            <ellipse cx="115" cy="124" rx="15" ry="9" />
            <ellipse cx="180" cy="74" rx="15" ry="9" />
            <ellipse cx="237" cy="43" rx="15" ry="9" />
          </g>
          <path d="M20 65V15H70M260 15H310V65M20 185V235H70M260 235H310V185" fill="none" className="stroke-primary" strokeWidth="4" />
        </svg>
        <p className="mt-3 text-center font-mono text-xs text-accent">{t('scan.status')}</p>
      </div>
      <div className="min-w-0">
        {scanSteps.map((step) => (
          <article key={step.key} className="border-b border-border py-5 first:pt-0" data-testid={`scan-step-${step.key}`}>
            <h2 className="font-heading text-2xl font-semibold text-foreground">{t(`scan.steps.${step.key}.title`)}</h2>
            <p className="mt-2 text-base leading-relaxed text-muted-foreground">{t(`scan.steps.${step.key}.description`)}</p>
          </article>
        ))}
      </div>
    </section>
  )
}

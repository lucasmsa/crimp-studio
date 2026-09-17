import { useTranslation } from 'react-i18next'

/** The teaser uses the same poster title and restrained sticker as the studio. */
export function ScanHero() {
  const { t } = useTranslation()

  return (
    <section className="relative">
      <span
        className="mb-5 inline-block -rotate-3 border-2 border-foreground bg-accent px-3 py-1 font-body text-xs font-medium text-accent-foreground sm:absolute sm:right-0 sm:top-4 sm:mb-0"
        data-testid="scan-badge"
      >
        {t('scan.badge')}
      </span>
      <h1 className="relative font-poster uppercase leading-none" data-testid="scan-title">
        <span
          aria-hidden
          className="absolute left-1.5 top-1.5 block -skew-x-6 text-[clamp(4rem,10vw,5.5rem)] text-poster-shadow select-none"
        >
          {t('scan.title')}
        </span>
        <span className="relative block -skew-x-6 text-[clamp(4rem,10vw,5.5rem)] text-foreground">
          {t('scan.title')}
        </span>
      </h1>
      <p className="mt-5 max-w-3xl text-lg leading-relaxed text-muted-foreground sm:text-xl" data-testid="scan-tagline">
        {t('scan.tagline')}
      </p>
    </section>
  )
}

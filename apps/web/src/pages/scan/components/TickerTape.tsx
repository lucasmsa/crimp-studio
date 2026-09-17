import { useTranslation } from 'react-i18next'
import { marqueeCopies, marqueeHalves } from '../config/scanTeaserConfig'

/**
 * Skate-video ticker strip. The phrase list renders twice so the
 * -50% translate loop is seamless.
 */
export function TickerTape() {
  const { t } = useTranslation()

  return (
    <div
      className="relative -rotate-1 overflow-hidden border-y-2 border-foreground bg-primary py-2"
      data-testid="scan-ticker"
    >
      <div className="flex w-max animate-marquee motion-reduce:animate-none">
        {marqueeHalves.map((half) => (
          <div key={half.key} aria-hidden={half.hidden} className="flex shrink-0">
            {marqueeCopies.map((copy) => (
              <span
                key={copy}
                className="mx-6 font-poster text-2xl uppercase tracking-wide text-primary-foreground"
              >
                {t('scan.marquee')}
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

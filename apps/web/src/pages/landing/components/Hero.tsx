import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Scene } from '@/components/three'
import { Button } from '@/components/ui/button'
import { TapeCross } from '@/components/ui/TapeCross'

export function Hero() {
  const { t } = useTranslation()

  return (
    <section className="grid items-center gap-10 py-8 sm:py-12 lg:grid-cols-2 lg:gap-16">
      <div className="min-w-0 max-w-xl">
        {/* Layered poster title */}
        <h1
          className="relative max-w-md font-poster uppercase leading-[0.96]"
          data-testid="landing-title"
        >
          <span
            aria-hidden
            className="absolute left-1.5 top-1.5 block -skew-x-6 text-[clamp(4rem,10vw,7rem)] text-poster-shadow select-none"
          >
            {t('landing.hero.title')}
          </span>
          <span className="relative block -skew-x-6 text-[clamp(4rem,10vw,7rem)] text-foreground">
            {t('landing.hero.title')}
          </span>
        </h1>

        <p className="mt-6 max-w-lg text-base leading-relaxed text-muted-foreground sm:text-lg">
          {t('landing.hero.subtitle')}
        </p>

        <div className="mt-7 flex flex-wrap items-center gap-4">
          <Button size="lg" asChild>
            <Link to="/editor">{t('landing.cta.openEditor')}</Link>
          </Button>
          <Button variant="outline" size="lg" asChild>
            <Link to="/about">{t('landing.cta.learnMore')}</Link>
          </Button>
        </div>
      </div>

      {/* Shoe scene framed like a trading card */}
      <div className="relative mx-auto aspect-[6/5] w-[calc(100%-1rem)] max-w-xl rotate-1 border-2 border-foreground bg-card shadow-[8px_8px_0_0_var(--color-foreground)] lg:w-full">
        <TapeCross className="absolute -left-4 -top-4 h-10 w-10 opacity-90" />
        <TapeCross className="absolute -right-3 -bottom-3 h-8 w-8 rotate-6 opacity-80" />
        <Scene className="w-full h-full" />
      </div>
    </section>
  )
}

import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { AppHeader } from '@/components/AppHeader'

const sectionTitle = 'font-heading text-2xl font-semibold'

export function AboutPage() {
  const { t } = useTranslation()

  return (
    <div className="min-h-screen overflow-x-hidden bg-background text-foreground">
      <AppHeader />
      <main className="relative mx-auto max-w-7xl px-6 py-10 sm:py-12 lg:px-10">

        {/* Poster header */}
        <h1 className="relative font-poster uppercase leading-none" data-testid="about-title">
          <span
            aria-hidden
            className="absolute left-1.5 top-1.5 block -skew-x-6 text-[clamp(4rem,10vw,5.5rem)] text-poster-shadow select-none"
          >
            {t('about.title')}
          </span>
          <span className="relative block -skew-x-6 text-[clamp(4rem,10vw,5.5rem)] text-foreground">
            {t('about.title')}
          </span>
        </h1>
        <p className="mt-4 text-lg text-muted-foreground">{t('about.subtitle')}</p>

        {/* Story */}
        <section className="mt-9 grid gap-4 border-y border-border py-7 md:grid-cols-[12rem_1fr] md:gap-8">
          <h2 className={sectionTitle}>{t('about.story.title')}</h2>
          <p className="max-w-3xl leading-relaxed text-muted-foreground">{t('about.story.content')}</p>
        </section>

        {/* Pillars */}
        <section className="mt-8">
          <h2 className={sectionTitle}>{t('about.pillars.title')}</h2>
          <div className="mt-6 grid gap-8 sm:grid-cols-2 sm:gap-10">
            <article
              className="border-t-2 border-foreground pt-5"
              data-testid="about-pillar-studio"
            >
              <h3 className="font-heading text-2xl font-semibold">
                  {t('about.pillars.studio.title')}
              </h3>
              <p className="mt-3 leading-relaxed text-muted-foreground">
                {t('about.pillars.studio.description')}
              </p>
              <Button variant="link" asChild className="mt-3 px-0 font-body normal-case tracking-normal">
                <Link to="/editor">{t('landing.cta.openEditor')}</Link>
              </Button>
            </article>
            <article
              className="border-t-2 border-foreground pt-5"
              data-testid="about-pillar-scan"
            >
              <h3 className="flex flex-wrap items-center gap-4 font-heading text-2xl font-semibold">
                  {t('about.pillars.scan.title')}
                <span className="-rotate-3 border-2 border-foreground bg-accent px-2 py-1 font-body text-xs font-medium text-accent-foreground">
                  {t('scan.badge')}
                </span>
              </h3>
              <p className="mt-3 leading-relaxed text-muted-foreground">
                {t('about.pillars.scan.description')}
              </p>
              <Button variant="link" asChild className="mt-3 px-0 font-body normal-case tracking-normal">
                <Link to="/scan">{t('landing.cta.scanSoon')}</Link>
              </Button>
            </article>
          </div>
        </section>

        {/* Roadmap */}
        <section className="mt-10 border-t border-border pt-7">
          <h2 className={sectionTitle}>{t('about.roadmap.title')}</h2>
          <ul className="mt-6 space-y-3">
            <li className="flex items-center gap-3">
              <span className="inline-block border-2 border-foreground bg-success px-1.5 font-mono text-xs font-bold text-success-foreground">
                ✓
              </span>
              <span>{t('about.roadmap.done')}</span>
            </li>
            <li className="flex items-center gap-3">
              <span className="inline-block -rotate-3 border-2 border-foreground bg-primary px-1.5 font-mono text-xs font-bold uppercase text-primary-foreground">
                →
              </span>
              <span>{t('about.roadmap.now')}</span>
            </li>
            <li className="flex items-center gap-3">
              <span className="inline-block border-2 border-border px-1.5 font-mono text-xs font-bold text-muted-foreground">
                ○
              </span>
              <span className="text-muted-foreground">{t('about.roadmap.next')}</span>
            </li>
          </ul>
        </section>

        {/* Credits */}
        <section className="mt-10 border-t border-border pt-7">
          <h2 className={sectionTitle}>{t('about.credits.title')}</h2>
          <div className="mt-4 space-y-3 text-muted-foreground">
            <p>
              {t('about.credits.holds')}{' '}
              <a
                href="https://www.printables.com/@JeremyLAFAYE_2080610"
                target="_blank"
                rel="noopener noreferrer"
                className="text-foreground underline decoration-primary decoration-2 underline-offset-4 hover:decoration-4"
              >
                Jérémy LAFAYE
              </a>{' '}
              (
              <a
                href="https://github.com/JeremSparte/BHToolset"
                target="_blank"
                rel="noopener noreferrer"
                className="text-foreground underline decoration-primary decoration-2 underline-offset-4 hover:decoration-4"
              >
                BHToolset
              </a>
              , CC BY-SA)
            </p>
            <p>
              {t('about.credits.model')}{' '}
              <a
                href="https://sketchfab.com/evan4129"
                target="_blank"
                rel="noopener noreferrer"
                className="text-foreground underline decoration-primary decoration-2 underline-offset-4 hover:decoration-4"
              >
                EFX on Sketchfab
              </a>
            </p>
          </div>
        </section>

        {/* Back */}
        <div className="mt-10">
          <Button variant="outline" asChild>
            <Link to="/">{t('common.backHome')}</Link>
          </Button>
        </div>
      </main>
    </div>
  )
}

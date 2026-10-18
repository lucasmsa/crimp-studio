import { Hero } from './components/Hero'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { AppHeader } from '@/components/AppHeader'
import { Button } from '@/components/ui/button'

export function LandingPage() {
  const { t } = useTranslation()

  return (
    <div className="min-h-screen overflow-x-hidden bg-background text-foreground">
      <AppHeader />
      <main className="mx-auto max-w-7xl px-6 pb-12 lg:px-10">
        <Hero />
        <section aria-label={t('about.pillars.title')} className="grid gap-8 pt-6 sm:grid-cols-2 sm:gap-10">
          <article className="border-t-2 border-foreground pt-5" data-testid="landing-studio-card">
            <h2 className="font-heading text-2xl font-semibold">{t('about.pillars.studio.title')}</h2>
            <p className="mt-3 text-base leading-relaxed text-muted-foreground">{t('landing.studio.description')}</p>
            <Button variant="link" asChild className="mt-3 px-0 font-body normal-case tracking-normal">
              <Link to="/editor">{t('landing.cta.openEditor')}</Link>
            </Button>
          </article>
          <article className="border-t-2 border-foreground pt-5">
            <h2 className="flex flex-wrap items-center gap-4 font-heading text-2xl font-semibold">
              {t('about.pillars.scan.title')}
              <span className="-rotate-3 border-2 border-foreground bg-accent px-2 py-1 font-body text-xs font-medium text-accent-foreground">
                {t('scan.badge')}
              </span>
            </h2>
            <p className="mt-3 text-base leading-relaxed text-muted-foreground">{t('about.pillars.scan.description')}</p>
            <Button variant="link" asChild className="mt-3 px-0 font-body normal-case tracking-normal">
              <Link to="/scan" data-testid="landing-scan-sticker">{t('landing.cta.scanSoon')}</Link>
            </Button>
          </article>
        </section>
      </main>
    </div>
  )
}

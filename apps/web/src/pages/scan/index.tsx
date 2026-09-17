import { ScanHero } from './components/ScanHero'
import { StepsBoard } from './components/StepsBoard'
import { TickerTape } from './components/TickerTape'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { AppHeader } from '@/components/AppHeader'
import { Button } from '@/components/ui/button'

/**
 * Scan pillar teaser: photo in, problems and beta out. Poster energy
 * borrowed from early-2000s skate games while the real thing is built
 * (PRD: docs/prd/scan.md).
 */
export function ScanPage() {
  const { t } = useTranslation()

  return (
    <div className="min-h-screen overflow-x-hidden bg-background text-foreground">
      <AppHeader />
      <main className="mx-auto max-w-7xl px-6 py-10 sm:py-12 lg:px-10">
        <ScanHero />
        <StepsBoard />
        <div className="mt-9 mb-5">
          <Button asChild size="lg">
            <Link to="/editor" data-testid="scan-back-link">{t('scan.backToStudio')}</Link>
          </Button>
        </div>
      </main>
      <TickerTape />
    </div>
  )
}

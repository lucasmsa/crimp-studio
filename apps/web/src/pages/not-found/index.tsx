import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { AppHeader } from '@/components/AppHeader'
import { Button } from '@/components/ui/button'

export function NotFoundPage() {
  const { t } = useTranslation()

  return (
    <div className="min-h-screen overflow-x-hidden bg-background text-foreground">
      <AppHeader />
      <main className="mx-auto max-w-7xl px-6 py-16 lg:px-10" data-testid="not-found">
        <h1 className="-skew-x-6 font-poster text-[clamp(3.5rem,10vw,5.5rem)] uppercase leading-none">
          {t('notFound.title')}
        </h1>
        <p className="mt-4 max-w-xl text-lg text-muted-foreground">{t('notFound.body')}</p>
        <Button asChild size="lg" className="mt-8">
          <Link to="/">{t('common.backHome')}</Link>
        </Button>
      </main>
    </div>
  )
}

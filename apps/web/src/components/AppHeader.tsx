import { useTranslation } from 'react-i18next'
import { Link, NavLink } from 'react-router-dom'
import { ThemeToggle } from '@/components/ThemeToggle'
import { Button } from '@/components/ui/button'
import { appNavigation } from './config/appNavigation'

/** Shared navigation and theme control for the studio and its public pages. */
export function AppHeader() {
  const { t } = useTranslation()

  return (
    <header className="relative z-20 shrink-0 border-b-2 border-foreground bg-background" data-testid="app-header">
      <div className="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3 sm:px-6 lg:px-10">
        <Link
          to="/"
          aria-label={t('common.navigation.home')}
          className="-skew-x-6 whitespace-nowrap font-poster text-lg uppercase leading-none text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring sm:text-xl"
        >
          {t('common.appName')}
        </Link>
        <div className="flex items-center gap-2 sm:gap-4 pointer-coarse:max-sm:gap-3">
          <nav aria-label={t('common.navigation.label')} className="flex items-center gap-0.5 sm:gap-2 pointer-coarse:max-sm:gap-1.5">
            {appNavigation.map((item) => (
              <Button key={item.to} variant="ghost" size="sm" asChild className="touch-target h-8 px-1.5 font-body text-xs font-medium normal-case tracking-normal aria-[current=page]:underline aria-[current=page]:decoration-2 aria-[current=page]:underline-offset-4 sm:px-2 sm:text-sm">
                <NavLink to={item.to}>{t(item.label)}</NavLink>
              </Button>
            ))}
          </nav>
          <ThemeToggle />
        </div>
      </div>
    </header>
  )
}

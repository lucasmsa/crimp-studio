import { Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { LoadingMoment } from '@/components/rive/lazyMoments'
import { useEditorLoading } from '../hooks/useEditorLoading'

/**
 * Poster-style entry overlay while hold models preload, with the Rive rope
 * following the progress (ADR-016). Fades out over
 * duration.base once the loading manager goes quiet, and lets clicks through
 * from the moment it starts fading.
 */
export function EditorLoading() {
  const { t } = useTranslation()
  const { ready, gone, progress } = useEditorLoading()

  if (gone) return null

  /* The plain bar shows until the rope is ready, and stays if Rive fails to load */
  const bar = (
    <div className="h-4 w-64 border-2 border-foreground bg-card shadow-[4px_4px_0_0_var(--color-foreground)]">
      <div className="h-full bg-primary transition-[width] duration-200" style={{ width: `${progress}%` }} />
    </div>
  )

  return (
    <div
      className={cn(
        'absolute inset-0 z-10 flex flex-col items-center justify-center gap-6 bg-background transition-opacity duration-200 ease-standard',
        ready && 'pointer-events-none opacity-0',
      )}
      data-testid="editor-loading"
    >
      <span className="-skew-x-6 font-poster text-6xl uppercase text-foreground md:text-8xl">
        {t('editor.loading.title')}
      </span>
      <Suspense fallback={<div className="flex h-40 w-80 items-center justify-center">{bar}</div>}>
        <LoadingMoment progress={progress} fallback={bar} />
      </Suspense>
      <span className="font-mono text-sm text-muted-foreground">{progress}%</span>
    </div>
  )
}

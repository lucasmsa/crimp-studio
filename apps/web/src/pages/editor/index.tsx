import { Suspense, lazy } from 'react'
import { useTranslation } from 'react-i18next'
import { Focus, MoreHorizontal, Redo2, Undo2 } from 'lucide-react'
import { AppHeader } from '@/components/AppHeader'
import { Button } from '@/components/ui/button'
import { WallCanvas3D } from './components/WallCanvas3D'
import { EditorLoading } from './components/EditorLoading'
import { ToolRail } from './components/ToolRail'
import { StatusStrip } from './components/StatusStrip'
import { SelectionPanel } from './components/SelectionPanel'
import { WallLibrary } from './components/WallLibrary'
import { useEditor } from './hooks/useEditor'

const EditorMoments = lazy(() => import('./components/EditorMoments'))

/**
 * The wall gets the screen. Chrome is the header, the tool rail, the status
 * strip, and the card the current selection hangs from.
 */
export function EditorPage() {
  const { t } = useTranslation()
  const { library, fileMenuRef, canUndo, canRedo, undo, redo, resetView, openNew, openLoad, openSave, closeLibrary } = useEditor()

  return (
    <div className="flex h-dvh min-h-[32rem] flex-col bg-background text-foreground">
      <AppHeader />
      <div className="relative z-40 flex shrink-0 items-center justify-between gap-2 border-b-2 border-foreground px-3 py-2 md:px-6" data-testid="editor-toolbar">
        <h1 className="min-w-0 font-poster text-lg uppercase tracking-wide md:text-2xl">{t('editor.title')}</h1>
        <div className="flex shrink-0 items-center gap-2 pointer-coarse:gap-3">
          <Button variant="outline" size="icon-sm" className="touch-target md:w-auto md:px-3" onClick={resetView} aria-label={t('editor.actions.resetView')} title={t('editor.actions.resetViewHint')} data-testid="reset-view">
            <Focus />
            <span className="hidden md:inline">{t('editor.actions.resetView')}</span>
          </Button>
          <Button variant="outline" size="icon-sm" className="touch-target md:w-auto md:px-3" onClick={undo} disabled={!canUndo} aria-label={t('editor.actions.undo')} title={t('editor.actions.undo')} data-testid="undo">
            <Undo2 />
            <span className="hidden md:inline">{t('editor.actions.undo')}</span>
          </Button>
          <Button variant="outline" size="icon-sm" className="touch-target md:w-auto md:px-3" onClick={redo} disabled={!canRedo} aria-label={t('editor.actions.redo')} title={t('editor.actions.redo')} data-testid="redo">
            <Redo2 />
            <span className="hidden md:inline">{t('editor.actions.redo')}</span>
          </Button>
          <Button variant="outline" size="sm" className="hidden md:inline-flex" onClick={openNew} data-testid="open-new">
            {t('editor.actions.new')}
          </Button>
          <Button variant="outline" size="sm" className="hidden md:inline-flex" onClick={openLoad} data-testid="open-load">
            {t('editor.actions.load')}
          </Button>
          <Button size="sm" className="touch-target" onClick={openSave} data-testid="open-save">
            {t('editor.actions.save')}
          </Button>
          <details ref={fileMenuRef} className="relative md:hidden" data-testid="file-menu">
            <summary className="touch-target flex size-8 cursor-pointer list-none items-center justify-center border-2 border-foreground bg-card text-foreground shadow-[2px_2px_0_0_var(--color-foreground)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden" aria-label={t('editor.actions.more')} title={t('editor.actions.more')} data-testid="file-menu-toggle">
              <MoreHorizontal size={16} aria-hidden />
            </summary>
            <div className="absolute right-0 top-full mt-3 flex min-w-36 flex-col gap-2 border-2 border-foreground bg-card p-2 shadow-[4px_4px_0_0_var(--color-foreground)]">
              <Button variant="outline" size="sm" onClick={openNew} data-testid="mobile-new">{t('editor.actions.new')}</Button>
              <Button variant="outline" size="sm" onClick={openLoad} data-testid="mobile-load">{t('editor.actions.load')}</Button>
            </div>
          </details>
        </div>
      </div>

      <main className="relative min-h-0 flex-1" aria-label={t('editor.title')}>
        {/* Absolute rather than stretched: the canvas needs a height a
            percentage can resolve against, and a flex-grown box does not
            give its children one */}
        <div className="absolute inset-2 md:inset-4">
          <WallCanvas3D />
        </div>
        <ToolRail />
        <SelectionPanel />
        <StatusStrip />
        <Suspense fallback={null}>
          <EditorMoments />
        </Suspense>
        <EditorLoading />
      </main>

      <WallLibrary mode={library} onClose={closeLibrary} />
    </div>
  )
}

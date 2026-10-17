import { Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import { EmptyLibraryMoment } from '@/components/rive/lazyMoments'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { readoutLine, sectionLabel } from '../../config/editorControlStyles'
import { LIBRARY_COPY, type LibraryMode } from './config/libraryMode'
import { getConfirmCopy } from './config/confirmCopy'
import { useWallLibrary } from './hooks/useWallLibrary'
import { WallSlotRow } from './components/WallSlotRow'

interface WallLibraryProps {
  mode: LibraryMode | null
  onClose: () => void
}

/**
 * The saved walls. One card for all three buttons: SAVE writes into a slot or a
 * new one, LOAD opens one, and NEW WALL asks before throwing away what is on
 * screen (ADR-009).
 */
export function WallLibrary({ mode, onClose }: WallLibraryProps) {
  return (
    <Dialog open={mode !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent data-testid="wall-library">
        {mode && <LibraryBody mode={mode} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  )
}

/* Mounted only while the card is open, so every open starts from nothing:
   no name half typed, no refusal from last time, no confirm left standing */
function LibraryBody({ mode, onClose }: { mode: LibraryMode; onClose: () => void }) {
  const { t } = useTranslation()
  const copy = LIBRARY_COPY[mode]
  const library = useWallLibrary(onClose, mode)
  const confirm = getConfirmCopy(library)

  return (
    <>
        <DialogHeader>
          <DialogTitle>{t(copy.titleKey)}</DialogTitle>
          <DialogDescription className={readoutLine}>
            {library.unsaved ? t('editor.library.unsaved') : t('editor.library.subtitle')}
          </DialogDescription>
        </DialogHeader>

        {mode === 'save' && (
          <div className="space-y-2">
            <label className={sectionLabel} htmlFor="wall-name">
              {t('editor.library.nameLabel')}
            </label>
            <div className="flex gap-2">
              <input
                id="wall-name"
                value={library.name}
                onChange={(event) => library.setName(event.target.value)}
                maxLength={60}
                className="min-w-0 flex-1 border-2 border-border bg-card px-2 py-1.5 font-body text-sm text-foreground outline-none focus-visible:border-primary"
                data-testid="wall-name"
              />
              <Button variant="outline" size="sm" onClick={() => library.save(null)} data-testid="wall-save-new">
                {t('editor.library.saveNew')}
              </Button>
            </div>
          </div>
        )}

        {library.pending && (
          <div
            className="space-y-2 border-2 border-primary bg-card p-2"
            role="alertdialog"
            aria-label={t(confirm.messageKey)}
            data-testid="wall-library-confirm"
          >
            <p className="font-body text-sm text-foreground">
              {t(confirm.messageKey)}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {confirm.offersSaveFirst && (
                <Button variant="outline" size="sm" onClick={library.savePendingFirst} data-testid="wall-confirm-save">
                  {t('editor.library.confirm.saveFirst')}
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={library.confirmPending} data-testid="wall-confirm-anyway">
                {t(copy.confirmGoKey)}
              </Button>
              <Button variant="outline" size="sm" onClick={library.cancelPending} data-testid="wall-confirm-cancel">
                {t('editor.library.confirm.cancel')}
              </Button>
            </div>
          </div>
        )}

        {library.problem && (
          <p className="border-2 border-error bg-card p-2 font-body text-sm text-foreground" role="alert" data-testid="wall-library-problem">
            {t(`editor.library.problem.${library.problem}`)}
          </p>
        )}

        {copy.listsWalls && <SavedWalls mode={mode} library={library} />}
    </>
  )
}

/* The slots themselves. Starting a new wall does not list them, so this is
   where the list and its empty line live rather than inline in the card */
function SavedWalls({
  mode,
  library,
}: {
  mode: LibraryMode
  library: ReturnType<typeof useWallLibrary>
}) {
  const { t } = useTranslation()
  const copy = LIBRARY_COPY[mode]

  if (library.saved.length === 0) {
    return (
      <div className="space-y-2">
        {/* Box sized to the artboard so the card does not jump when the moment loads */}
        <div className="mx-auto h-[180px] w-[280px] max-w-full">
          <Suspense fallback={null}>
            <EmptyLibraryMoment />
          </Suspense>
        </div>
        <p className={readoutLine} data-testid="wall-library-empty">
          {t(copy.emptyKey)}
        </p>
      </div>
    )
  }

  return (
    <ul className="max-h-72 space-y-2 overflow-y-auto" data-testid="wall-library-list">
      {library.saved.map((entry) => (
        <WallSlotRow
          key={entry.id}
          entry={entry}
          current={entry.id === library.currentId}
          actionLabel={t(
            copy.picks === 'overwrite' ? 'editor.library.overwrite' : 'editor.library.open',
          )}
          onPick={() => library.pick(entry)}
          onRemove={() => library.remove(entry)}
        />
      ))}
    </ul>
  )
}

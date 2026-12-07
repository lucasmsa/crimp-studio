import { useTranslation } from 'react-i18next'
import { Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import type { Problem } from '@/stores/wallStore'

type KeptProblem = Problem & { gradeLabel: string; isShown: boolean }

interface YourProblemsDialogProps {
  open: boolean
  problems: KeptProblem[]
  onClose: () => void
  onShow: (id: string) => void
  onRemove: (id: string) => void
}

export function YourProblemsDialog({ open, problems, onClose, onShow, onRemove }: YourProblemsDialogProps) {
  const { t } = useTranslation()

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent data-testid="your-problems" aria-describedby={undefined}>
        <DialogTitle className="font-poster text-2xl uppercase">{t('problems.mine.open')}</DialogTitle>
        {problems.length === 0 ? (
          <p className="text-muted-foreground">{t('problems.mine.empty')}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {problems.map((problem) => (
              <li key={problem.id} className="flex items-stretch gap-2">
                <button
                  type="button"
                  className="flex flex-1 cursor-pointer items-center gap-3 border-2 border-foreground px-3 py-2 text-left hover:bg-accent/20 aria-pressed:bg-card aria-pressed:shadow-[3px_3px_0_0_var(--color-foreground)]"
                  aria-pressed={problem.isShown}
                  aria-label={t('problems.mine.show', { name: problem.name })}
                  onClick={() => onShow(problem.id)}
                  data-testid={`kept-${problem.id}`}
                >
                  <span className="size-4 shrink-0 rounded-full border-2 border-foreground" style={{ backgroundColor: problem.color }} aria-hidden />
                  <span className="font-semibold">{problem.name}</span>
                  <span className="ml-auto font-poster text-xl">{problem.gradeLabel}</span>
                </button>
                <button
                  type="button"
                  className="grid w-10 cursor-pointer place-items-center border-2 border-foreground hover:bg-destructive hover:text-destructive-foreground"
                  aria-label={t('problems.mine.remove', { name: problem.name })}
                  onClick={() => onRemove(problem.id)}
                  data-testid={`remove-${problem.id}`}
                >
                  <Trash2 size={16} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  )
}

import { useTranslation } from 'react-i18next'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'

interface GradeHowDialogProps {
  open: boolean
  onClose: () => void
}

/** The model behind the grade, one tap away from the card: how it is found and what it does not mean */
export function GradeHowDialog({ open, onClose }: GradeHowDialogProps) {
  const { t } = useTranslation()

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent data-testid="grade-how">
        <div className="flex items-center justify-between gap-3 pr-8">
          <DialogTitle className="font-poster text-2xl uppercase">{t('problems.how.title')}</DialogTitle>
          <span className="bg-foreground px-2 font-poster text-sm uppercase tracking-wider text-background">{t('problems.how.model')}</span>
        </div>
        <DialogDescription className="text-base text-foreground">{t('problems.how.intro')}</DialogDescription>
        <p>{t('problems.how.crux')}</p>
        <p>{t('problems.how.limits')}</p>
      </DialogContent>
    </Dialog>
  )
}

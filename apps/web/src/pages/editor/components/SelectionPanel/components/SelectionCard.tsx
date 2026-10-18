import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { chromePanel } from '../../../config/editorControlStyles'
import { useSelectionCard } from '../hooks/useSelectionCard'

interface SelectionCardProps {
  label: string
  testId: string
  cardRef: React.RefObject<HTMLDivElement | null>
  children: ReactNode
}

/** The card the current selection's controls live in, parked in the corner */
export function SelectionCard({ label, testId, cardRef, children }: SelectionCardProps) {
  const { t } = useTranslation()
  const { trapRef, dismiss } = useSelectionCard()

  return (
    <div ref={cardRef} className="pointer-events-auto">
      <div
        ref={trapRef}
        role="dialog"
        aria-label={label}
        tabIndex={-1}
        className={cn('relative max-h-[42dvh] outline-none w-full space-y-2 overflow-y-auto overscroll-contain p-3 md:max-h-[calc(100dvh-14rem)] md:w-80', chromePanel)}
        data-testid={testId}
      >
        <div className="flex justify-end">
          <Button variant="ghost" size="icon-sm" className="touch-target" onClick={dismiss} aria-label={t('editor.selection.close')} data-testid="close-selection">
            <X />
          </Button>
        </div>
        {children}
      </div>
    </div>
  )
}

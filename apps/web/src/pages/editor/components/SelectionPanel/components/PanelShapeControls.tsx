import { useTranslation } from 'react-i18next'
import { sectionLabel } from '../../../config/editorControlStyles'
import { usePanelShapeControls } from '../hooks/usePanelShapeControls'

export function PanelShapeControls({ faceId }: { faceId: string }) {
  const { t } = useTranslation()
  const { controls, invalid, conflict, needsDepth, needsDepthHint } = usePanelShapeControls(faceId)

  return (
    <section className="space-y-3 border-t border-border pt-3" aria-label={t('editor.shape.label')}>
      <h3 className={sectionLabel}>{t('editor.shape.label')}</h3>
      <p className="text-xs text-muted-foreground">{t('editor.shape.hint')}</p>
      {controls.map(({ key, label, readout, ...input }) => (
        <label key={key} className="block space-y-1">
          <span className="flex justify-between gap-3 text-xs">
            <span>{label}</span>
            <output className="font-mono tabular-nums" data-testid={`shape-${key}-value`}>{readout}</output>
          </span>
          <input
            {...input}
            type="range"
            aria-label={label}
            aria-invalid={invalid}
            className="w-full accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:accent-muted-foreground"
            data-testid={`shape-${key}`}
          />
        </label>
      ))}
      {needsDepth && <p id="shape-needs-depth" className="text-xs text-muted-foreground" data-testid="shape-needs-depth">{needsDepthHint}</p>}
      {conflict && <p id="shape-conflict" role="alert" className="border-l-2 border-destructive pl-2 text-sm text-foreground" data-testid="shape-conflict">{conflict}</p>}
    </section>
  )
}

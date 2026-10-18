import { useTranslation } from 'react-i18next'
import { PanelLeftClose, PanelLeftOpen, SlidersHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { PlacementOptions } from './components/PlacementOptions'
import { useToolRail } from './hooks/useToolRail'
import {
  chromePanel,
  holdTypeButtonBase,
  holdTypeButtonStates,
  sectionLabel,
} from '../../config/editorControlStyles'

/**
 * The tools, down the left edge of the canvas. One of them is armed at all
 * times, and the armed tool brings its own settings with it.
 */
export function ToolRail() {
  const { t } = useTranslation()
  const { editorMode, tools, showPlacementOptions, hint, collapsed, toggleCollapsed, clearHolds, mobileOptionsOpen, toggleMobileOptions } = useToolRail()

  return (
    <div
      className={cn(
        /* Bounded by the canvas box and stopping short of the status strip, so
           on a short screen the options scroll inside the rail instead of
           pushing the page */
        'absolute left-3 right-3 top-3 z-30 p-2 md:left-4 md:right-auto md:top-4 md:flex md:max-h-[calc(100%-4.75rem)] md:flex-col md:space-y-3 md:p-3',
        collapsed ? 'md:w-14' : 'md:w-52',
        chromePanel,
      )}
      data-testid="tool-rail"
      data-collapsed={collapsed}
    >
      <div className="hidden shrink-0 items-center justify-between gap-2 md:flex">
        {!collapsed && <h2 className={sectionLabel}>{t('editor.rail.label')}</h2>}
        <button
          onClick={toggleCollapsed}
          aria-label={t(collapsed ? 'editor.rail.expand' : 'editor.rail.collapse')}
          aria-expanded={!collapsed}
          className={cn(
            holdTypeButtonBase,
            holdTypeButtonStates.idle,
            'ml-auto h-7 w-7 px-0',
          )}
          data-testid="rail-toggle"
        >
          {collapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
        </button>
      </div>

      <div className="flex items-center gap-2 md:block md:shrink-0 md:space-y-2">
        {tools.map((tool) => (
          <button
            key={tool.mode}
            onClick={tool.select}
            title={t(`editor.rail.tools.${tool.mode}`)}
            aria-label={t(`editor.rail.tools.${tool.mode}`)}
            aria-pressed={tool.selected}
            className={cn(
              holdTypeButtonBase,
              'h-12 min-w-0 flex-1 flex-col md:h-auto md:w-full md:flex-row',
              collapsed ? 'justify-center px-0' : 'justify-center gap-2 px-2 md:justify-start',
              tool.selected
                ? holdTypeButtonStates.selected
                : holdTypeButtonStates.idle,
            )}
            data-testid={`tool-${tool.mode}`}
          >
            <svg
              aria-hidden
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <path d={tool.icon} />
            </svg>
            <span className={cn('text-[10px] md:text-xs', collapsed && 'md:hidden')}>{t(`editor.rail.tools.${tool.mode}`)}</span>
          </button>
        ))}
        <button
          onClick={toggleMobileOptions}
          aria-label={t(mobileOptionsOpen ? 'editor.rail.collapse' : 'editor.rail.expand')}
          aria-expanded={mobileOptionsOpen}
          aria-controls="mobile-tool-options"
          className={cn(holdTypeButtonBase, holdTypeButtonStates.idle, 'touch-target h-12 w-10 shrink-0 md:hidden')}
          data-testid="mobile-rail-toggle"
        >
          <SlidersHorizontal size={16} />
        </button>
      </div>

      {/* -mr-1 pr-1: a pressed button shifts 2px right; without room for it the
          column overflows sideways, and focus or scrollIntoView then scrolls it,
          clipping every label on the left edge */}
      <div id="mobile-tool-options" className={cn('-mr-1 max-h-[38dvh] space-y-3 overflow-y-auto overscroll-contain pr-1 md:max-h-none md:min-h-0 md:flex-1', mobileOptionsOpen ? 'mt-3 block' : 'hidden', collapsed ? 'md:hidden' : 'md:block')}>
        {showPlacementOptions && <PlacementOptions />}
        <p role="status" className="text-xs text-muted-foreground empty:hidden" data-testid={`${editorMode}-tool-hint`}>{hint}</p>

        <div className="border-t-2 border-border pt-3">
          <Button
            variant="outline"
            size="sm"
            className="w-full"
            onClick={clearHolds}
            data-testid="clear-holds"
          >
            {t('editor.actions.clear')}
          </Button>
        </div>
      </div>
    </div>
  )
}

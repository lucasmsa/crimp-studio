import type { GlyphLayer } from '../config/holdGlyphs'

/** A family or finish glyph from config/holdGlyphs.ts, sized for a card button */
export function HoldGlyph({ layers, testId }: { layers: GlyphLayer[]; testId: string }) {
  return (
    <svg viewBox="0 0 24 24" width={20} height={20} aria-hidden="true" focusable="false" className="shrink-0" data-testid={testId}>
      {layers.map((layer, index) => (
        <path
          key={index}
          d={layer.d}
          fill={layer.fill}
          stroke={layer.stroke}
          strokeWidth={layer.width}
          strokeLinejoin={layer.join}
          strokeLinecap="round"
        />
      ))}
    </svg>
  )
}

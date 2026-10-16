import StampMoment from '@/components/rive/moments/StampMoment'
import { useEditorStamps } from '@/hooks/rive/useEditorStamps'

/** Where the saved and cut stamps play, over the top of the wall */
export function EditorStamps() {
  const stamp = useEditorStamps()

  if (!stamp) return null

  return (
    <div className="pointer-events-none absolute left-1/2 top-6 z-30 h-[120px] w-[240px] -translate-x-1/2" data-testid="editor-stamps">
      <StampMoment key={`${stamp.kind}-${stamp.id}`} kind={stamp.kind} />
    </div>
  )
}

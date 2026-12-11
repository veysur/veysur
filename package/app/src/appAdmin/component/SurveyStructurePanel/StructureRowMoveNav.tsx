import React from 'react'

import { ConfirmDialog } from 'component/DialogConfirmClickable'
import {
  useElementMove,
  useElementPosition,
  MoveKind,
} from 'appAdmin/component/SurveyEditor'
import { MoveNav } from 'appAdmin/component/SurveyEditor/MoveNav'

interface StructureRowMoveNavProps {
  kind: MoveKind
  id: string
}

/**
 * Up/down buttons on the focused Structure row, the non-drag way to reorder
 * (drag is unreliable on touch). Mount it for the focused row only, so
 * unfocused rows carry no extra subscriptions. It calls the same operations as
 * the canvas cards, so a question can cross into the neighbouring group.
 */
export const StructureRowMoveNav: React.FC<StructureRowMoveNavProps> = ({
  kind,
  id,
}) => {
  const { canMoveUp, canMoveDown } = useElementPosition(kind, id)
  const { moveUp, moveDown, announcement, dialogState, closeDialog } =
    useElementMove(kind, id)

  return (
    <div
      className="ml-1 flex-shrink-0"
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <MoveNav
        layout="inline"
        tooltipSide="bottom"
        itemType={kind === 'content' ? 'element' : kind}
        onMoveUp={canMoveUp ? moveUp : undefined}
        onMoveDown={canMoveDown ? moveDown : undefined}
      />
      <span role="status" aria-live="polite" className="sr-only">
        {announcement}
      </span>
      <ConfirmDialog
        open={dialogState.open}
        title="Moving this item affects a condition"
        message={dialogState.message}
        actionText="Move anyway"
        onConfirm={dialogState.onConfirm}
        onOpenChange={(open) => !open && closeDialog()}
      />
    </div>
  )
}

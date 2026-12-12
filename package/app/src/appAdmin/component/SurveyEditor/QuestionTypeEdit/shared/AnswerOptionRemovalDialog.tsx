import React from 'react'

import { ConfirmDialog } from '@/component/DialogConfirmClickable'

import type { useAnswerOptionHandlers } from './useAnswerOptionHandlers'

type Props = Pick<
  ReturnType<typeof useAnswerOptionHandlers>,
  'dialogState' | 'closeDialog'
>

export const AnswerOptionRemovalDialog: React.FC<Props> = ({
  dialogState,
  closeDialog,
}) => (
  <ConfirmDialog
    open={dialogState.open}
    title="This answer option is used in a condition"
    message={dialogState.message}
    actionText="Delete anyway"
    onConfirm={dialogState.onConfirm}
    onOpenChange={(open) => !open && closeDialog()}
  />
)

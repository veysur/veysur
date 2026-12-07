import React from 'react'
import { Trash2 } from 'lucide-react'

import { DropdownMenuItem } from 'component/shadcn/dropdown-menu'
import { DialogConfirmClickable } from 'component/DialogConfirmClickable'

interface DestructiveMenuItemProps {
  label: string
  title: string
  message: string
  comment: string
  actionText: string
  onConfirm: () => void
  testId?: string
}

/** A red, confirm-guarded delete entry for an editor action menu. */
export const DestructiveMenuItem: React.FC<DestructiveMenuItemProps> = ({
  label,
  title,
  message,
  comment,
  actionText,
  onConfirm,
  testId,
}) => (
  <DialogConfirmClickable
    as={DropdownMenuItem}
    title={title}
    message={message}
    comment={comment}
    actionText={actionText}
    confirmAction={onConfirm}
    className="flex items-center gap-2 py-2 text-destructive focus:text-destructive"
    data-testid={testId}
  >
    <Trash2 className="h-4 w-4" />
    <span>{label}</span>
  </DialogConfirmClickable>
)

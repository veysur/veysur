import React from 'react'
import { Copy, Pencil } from 'lucide-react'
import { SurveySection } from 'veysur-common'

import {
  DropdownMenuItem,
  DropdownMenuSeparator,
} from 'component/shadcn/dropdown-menu'
import { ActionMenu } from 'component/ActionMenu'

import { DestructiveMenuItem } from './DestructiveMenuItem'

interface QuestionGroupActionMenuProps {
  group: SurveySection
  onDuplicate?: () => void
  onAddDescription?: () => void
  onDelete?: () => void
  onDeleteDescription?: () => void
  /** Shortened group name used in the confirm messages. */
  groupLabel?: string
}

export const QuestionGroupActionMenu: React.FC<
  QuestionGroupActionMenuProps
> = ({
  group,
  onDuplicate,
  onAddDescription,
  onDelete,
  onDeleteDescription,
  groupLabel = '',
}) => {
  return (
    <ActionMenu
      title={undefined}
      className="group-action-menu opacity-50 hover:opacity-100"
    >
      {onAddDescription && !group?.desc && (
        <DropdownMenuItem
          className="flex items-center gap-2 py-1"
          onClick={onAddDescription}
        >
          <Pencil className="h-4 w-4 text-primary" />
          <span>Add Description</span>
        </DropdownMenuItem>
      )}

      {onAddDescription && !group?.desc && onDuplicate && (
        <DropdownMenuSeparator />
      )}

      {onDuplicate && (
        <DropdownMenuItem
          className="flex items-center gap-2 py-1"
          onClick={onDuplicate}
        >
          <Copy className="h-4 w-4 text-primary" />
          <span>Duplicate Group</span>
        </DropdownMenuItem>
      )}

      {(onDeleteDescription && group.desc) || onDelete ? (
        <DropdownMenuSeparator />
      ) : null}

      {onDeleteDescription && group.desc && (
        <DestructiveMenuItem
          label="Delete Description"
          title="Delete Group Description"
          message={`Are you sure you want to delete the description of group "${groupLabel}"?`}
          comment="This cannot be undone and will delete all languages."
          actionText="Delete"
          onConfirm={onDeleteDescription}
          testId="delete-group-description-item"
        />
      )}

      {onDelete && (
        <DestructiveMenuItem
          label="Delete Group"
          title="Delete Group"
          message={`Are you sure you want to delete the group "${groupLabel}" and all its questions?`}
          comment="This cannot be undone and will delete all questions in this group."
          actionText="Delete"
          onConfirm={onDelete}
          testId="delete-group-item"
        />
      )}
    </ActionMenu>
  )
}

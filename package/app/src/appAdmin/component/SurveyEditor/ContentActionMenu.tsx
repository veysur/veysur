import React from 'react'

import { cn } from 'common/cn'
import { ActionMenu } from 'component/ActionMenu'

import { DestructiveMenuItem } from './DestructiveMenuItem'

interface ContentActionMenuProps {
  alwaysVisible?: boolean
  onDelete: () => void
  /** Shortened element text used in the confirm message. */
  contentLabel: string
}

export const ContentActionMenu: React.FC<ContentActionMenuProps> = ({
  alwaysVisible = false,
  onDelete,
  contentLabel,
}) => (
  <ActionMenu
    title={undefined}
    className={cn(
      'content-action-menu transition-opacity hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100',
      alwaysVisible ? 'opacity-100' : 'opacity-0',
    )}
  >
    <DestructiveMenuItem
      label="Delete"
      title="Delete content element"
      message={`Are you sure you want to delete "${contentLabel}"?`}
      comment="This cannot be undone."
      actionText="Delete"
      onConfirm={onDelete}
      testId="delete-content-item"
    />
  </ActionMenu>
)

import React from 'react'
import { Plus } from 'lucide-react'

import { Button } from 'component/shadcn/button'
import { AddElementMenu } from 'appAdmin/component/SurveyEditor/AddElementMenu'

interface StructureAddMenuProps {
  /** Group to append into; without it the menu can only add a group. */
  sectionId?: string
  variant: 'header' | 'group'
}

/**
 * Add control for the Structure panel. It appends to the end of the group,
 * through the same `AddElementMenu` the canvas insertion line uses.
 */
export const StructureAddMenu: React.FC<StructureAddMenuProps> = ({
  sectionId,
  variant,
}) => (
  <AddElementMenu
    sectionId={sectionId}
    appendToGroup
    targetLabel={sectionId ? 'to the end of the group' : 'a group'}
    trigger={
      variant === 'header' ? (
        <Button
          variant="ghost"
          size="sm"
          className="h-7 w-7 p-0"
          aria-label="Add element"
          data-testid="structure-add-header"
        >
          <Plus className="h-3.5 w-3.5" />
        </Button>
      ) : (
        <Button
          variant="ghost"
          size="sm"
          className="h-7 w-full justify-start gap-1 pl-6 text-xs text-muted-foreground"
          data-testid="structure-add-group-row"
        >
          <Plus className="h-3.5 w-3.5" />
          Add question
        </Button>
      )
    }
  />
)

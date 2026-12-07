import React from 'react'
import { Plus } from 'lucide-react'

import { cn } from 'common'
import { Button } from 'component/shadcn/button'

import { AddElementMenu } from './AddElementMenu'

type Props = {
  sectionId?: string
  prevElementId?: string
  className?: string
}

const REVEAL =
  'opacity-0 transition-opacity group-hover/add:opacity-100 group-focus-within/add:opacity-100 data-[state=open]:opacity-100 [@media(hover:none)]:opacity-40'

/**
 * Insertion line between elements. Quiet until hovered or focused (a faint
 * always-visible `+` on touch screens) and only a few pixels tall, so it does
 * not lengthen the document. An empty group gets a plain button instead.
 */
export const AddElementPanel: React.FC<Props> = ({
  sectionId,
  prevElementId,
  className,
}) => {
  const isEmptyGroup = Boolean(sectionId) && !prevElementId

  if (isEmptyGroup) {
    return (
      <div
        className={cn(
          'add-element-panel my-4 mx-4 flex justify-center',
          className,
        )}
        data-testid="add-element-panel"
      >
        <AddElementMenu
          sectionId={sectionId}
          targetLabel="to this group"
          trigger={
            <Button
              variant="outline"
              className="add-trigger-btn gap-2"
              data-testid="add-element-trigger"
            >
              <Plus className="h-4 w-4" />
              Add your first question
            </Button>
          }
        />
      </div>
    )
  }

  return (
    <div
      className={cn(
        'add-element-panel group/add -mt-4 mb-4 mx-4 flex h-6 items-center',
        className,
      )}
      data-testid="add-element-panel"
    >
      <hr className={cn('flex-grow mr-2', REVEAL)} />
      <AddElementMenu
        sectionId={sectionId}
        prevElementId={prevElementId}
        targetLabel={
          prevElementId ? 'after the element above' : 'to the survey'
        }
        trigger={
          <Button
            variant="outline"
            size="icon-sm"
            className={cn('add-trigger-btn size-6 rounded-full', REVEAL)}
            aria-label="Add element"
            data-testid="add-element-trigger"
          >
            <Plus className="h-3.5 w-3.5" />
          </Button>
        }
      />
      <hr className={cn('flex-grow ml-2', REVEAL)} />
    </div>
  )
}

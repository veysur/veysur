import React, { useState } from 'react'
import { CircleHelp, FileText, Layers } from 'lucide-react'

import { Button } from 'component/shadcn/button'
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from 'component/shadcn/popover'

import { AddElementTarget, useAddElement } from './hook/useAddElement'
import { QuestionTypeModal } from './QuestionTypeModal'
import { ContentTypeModal } from './ContentTypeModal'

type Props = AddElementTarget & {
  /** The button that opens the menu. */
  trigger: React.ReactNode
  /** Where the new element goes, shown at the top of the menu. */
  targetLabel: string
}

/**
 * Question / Content / Group picker with its type modals. The canvas insertion
 * line and the Structure panel both render it, so adding behaves the same from
 * either surface.
 */
export const AddElementMenu: React.FC<Props> = ({
  trigger,
  targetLabel,
  ...target
}) => {
  const { sectionId } = target
  const { addQuestion, addContent, addGroup } = useAddElement(target)
  const [isPopoverOpen, setIsPopoverOpen] = useState(false)
  const [isQuestionModalOpen, setIsQuestionModalOpen] = useState(false)
  const [isContentModalOpen, setIsContentModalOpen] = useState(false)

  return (
    <>
      <Popover open={isPopoverOpen} onOpenChange={setIsPopoverOpen}>
        <PopoverTrigger asChild>{trigger}</PopoverTrigger>
        <PopoverContent className="w-56 p-2">
          <p className="px-2 pb-1 text-xs text-muted-foreground">
            Add {targetLabel}
          </p>
          <div className="flex flex-col gap-1">
            {sectionId && (
              <Button
                variant="ghost"
                className="w-full justify-start gap-2"
                data-testid="add-question-trigger"
                onClick={() => {
                  setIsPopoverOpen(false)
                  setIsQuestionModalOpen(true)
                }}
              >
                <CircleHelp className="h-4 w-4" />
                Question
              </Button>
            )}
            {sectionId && (
              <Button
                variant="ghost"
                className="w-full justify-start gap-2"
                data-testid="add-content-trigger"
                onClick={() => {
                  setIsPopoverOpen(false)
                  setIsContentModalOpen(true)
                }}
              >
                <FileText className="h-4 w-4" />
                Content
              </Button>
            )}
            <Button
              variant="ghost"
              className="w-full justify-start gap-2"
              data-testid="add-group-trigger"
              onClick={() => {
                setIsPopoverOpen(false)
                addGroup()
              }}
            >
              <Layers className="h-4 w-4" />
              Group
            </Button>
          </div>
        </PopoverContent>
      </Popover>

      {sectionId && (
        <QuestionTypeModal
          key={isQuestionModalOpen ? 'open' : 'closed'}
          open={isQuestionModalOpen}
          onOpenChange={setIsQuestionModalOpen}
          onConfirm={(config) => {
            addQuestion(config)
            setIsQuestionModalOpen(false)
          }}
        />
      )}

      {sectionId && (
        <ContentTypeModal
          key={isContentModalOpen ? 'content-open' : 'content-closed'}
          open={isContentModalOpen}
          onOpenChange={setIsContentModalOpen}
          onConfirm={(config) => {
            addContent(config)
            setIsContentModalOpen(false)
          }}
        />
      )}
    </>
  )
}

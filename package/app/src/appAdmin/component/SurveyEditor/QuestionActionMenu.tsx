import React from 'react'
import { ArrowLeftRight, Copy, Pencil } from 'lucide-react'
import { cn } from 'common/cn'
import { isMatrixQuestionType, SurveyQuestion } from 'veysur-common'

import {
  DropdownMenuItem,
  DropdownMenuSeparator,
} from 'component/shadcn/dropdown-menu'
import { ActionMenu } from 'component/ActionMenu'
import { DialogConfirmClickable } from 'component/DialogConfirmClickable'

import { DestructiveMenuItem } from './DestructiveMenuItem'

interface QuestionActionMenuProps {
  question: SurveyQuestion
  alwaysVisible?: boolean
  onDuplicate?: () => void
  onAddDetail?: () => void
  onSwapAxisText?: () => void
  onDelete?: () => void
  onDeleteDetail?: () => void
  /** Shortened question text used in the confirm messages. */
  questionLabel?: string
}

export const QuestionActionMenu: React.FC<QuestionActionMenuProps> = ({
  question,
  alwaysVisible = false,
  onDuplicate,
  onAddDetail,
  onSwapAxisText,
  onDelete,
  onDeleteDetail,
  questionLabel = '',
}) => {
  const showSwapAxisText = onSwapAxisText && isMatrixQuestionType(question.type)
  const subquestionCount = question.subquestions?.length || 0
  const answerOptionCount = question.answerOptions?.length || 0
  const canSwapAxisText = subquestionCount > 0 && answerOptionCount > 0
  const swapCountMismatch = Math.abs(subquestionCount - answerOptionCount)
  const swapMessage =
    swapCountMismatch > 0
      ? `This swaps subquestion text with answer option labels. Subquestions and answer options have different counts, so ${swapCountMismatch} item${swapCountMismatch === 1 ? '' : 's'} on the longer side will have its label cleared.`
      : 'This swaps subquestion text with answer option labels.'

  return (
    <ActionMenu
      title={undefined}
      className={cn(
        'question-action-menu transition-opacity hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100',
        alwaysVisible ? 'opacity-100' : 'opacity-0',
      )}
    >
      {onAddDetail && !question?.detail && (
        <DropdownMenuItem
          className="flex items-center gap-2 py-1"
          onClick={onAddDetail}
        >
          <Pencil className="h-4 w-4 text-primary" />
          <span>Add Details</span>
        </DropdownMenuItem>
      )}

      {onAddDetail &&
        !question?.detail &&
        (onDuplicate || showSwapAxisText) && <DropdownMenuSeparator />}

      {onSwapAxisText && isMatrixQuestionType(question.type) && (
        <DialogConfirmClickable
          as={DropdownMenuItem}
          title="Swap Labels"
          message={swapMessage}
          actionText="Swap"
          confirmAction={onSwapAxisText}
          className="flex items-center gap-2 py-2"
          disabled={!canSwapAxisText}
        >
          <ArrowLeftRight className="h-4 w-4 text-primary" />
          <span>Swap Labels</span>
        </DialogConfirmClickable>
      )}

      {showSwapAxisText && onDuplicate && <DropdownMenuSeparator />}

      {onDuplicate && (
        <DropdownMenuItem
          className="flex items-center gap-2 py-2"
          onClick={onDuplicate}
        >
          <Copy className="h-4 w-4 text-primary" />
          <span>Duplicate Question</span>
        </DropdownMenuItem>
      )}

      {(onDeleteDetail && question.detail) || onDelete ? (
        <DropdownMenuSeparator />
      ) : null}

      {onDeleteDetail && question.detail && (
        <DestructiveMenuItem
          label="Delete Details"
          title="Delete Question Details"
          message={`Are you sure you want to delete the details of question "${questionLabel}"?`}
          comment="This will delete all languages and cannot be undone."
          actionText="Delete"
          onConfirm={onDeleteDetail}
          testId="delete-question-detail-item"
        />
      )}

      {onDelete && (
        <DestructiveMenuItem
          label="Delete Question"
          title="Delete Question"
          message={`Are you sure you want to delete "${questionLabel}"?`}
          comment="This cannot be undone."
          actionText="Delete Question"
          onConfirm={onDelete}
          testId="delete-question-item"
        />
      )}
    </ActionMenu>
  )
}

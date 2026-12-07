import React from 'react'
import { GripVertical, Type } from 'lucide-react'
import {
  SurveySection,
  SurveyElementBase,
  isSurveyContent,
} from 'veysur-common'

import { Badge } from 'component/shadcn/badge'
import { ListGroupItem } from 'component/shadcn/list-group'
import { cn } from 'common/cn'
import { stripHtml } from 'common'
import {
  useSurveyEditorFocus,
  useSurveyEditorStore,
  SURVEY_ENTITY_TYPE_ELEMENT,
  SURVEY_ENTITY_TYPE_CONTENT,
} from 'appAdmin/component/SurveyEditor'

import { contentTypeOptions } from 'appAdmin/component/SurveyAttribute/contentAttributeConfig'

import { SortableItem } from './SortableItem'
import { StructureRowMoveNav } from './StructureRowMoveNav'
import { toQuestionDndId } from './hook/dndId'
import { STRUCTURE_ROW_ID_ATTRIBUTE } from './hook/useRevealFocusedRow'
import { structureRowAria, structureRowClass } from './structureRowClass'

export interface QuestionItemViewProps {
  questionGroup: SurveySection
  question: SurveyElementBase
  showQuestionDetails?: boolean
  isDragOverlay?: boolean
}

export const QuestionItemView: React.FC<QuestionItemViewProps> = React.memo(
  function QuestionItemView({
    questionGroup,
    question,
    showQuestionDetails = false,
    isDragOverlay = false,
  }) {
    const langEditing = useSurveyEditorStore((state) => state.langEditing)
    const langDefault = useSurveyEditorStore((state) => state.langDefault)
    const defaults = useSurveyEditorStore((state) => state.defaults)
    const scrollToEntity = useSurveyEditorStore((state) => state.scrollToEntity)
    const { surveyFocus, setSurveyFocus } = useSurveyEditorFocus()

    const isContent = isSurveyContent(question)
    const entityType = isContent
      ? SURVEY_ENTITY_TYPE_CONTENT
      : SURVEY_ENTITY_TYPE_ELEMENT

    const handleOnClick = () => {
      setSurveyFocus({ entityType, id: question._id })
      const survey = useSurveyEditorStore.getState().survey
      if (!survey) return
      const presentation = survey.getPresentation(defaults)
      scrollToEntity(entityType, question._id, survey, presentation)
    }

    const focused =
      surveyFocus?.entityType == entityType && surveyFocus?.id == question._id

    const ContentIcon =
      contentTypeOptions.find((o) => o.type === question.type)?.icon ?? Type

    const label =
      stripHtml(question.text.getLang(langEditing, langDefault)) ||
      (isContent ? 'Content' : '')

    return (
      <SortableItem
        id={toQuestionDndId(question._id)}
        data={{ type: entityType, groupId: questionGroup._id }}
        isDragOverlay={isDragOverlay}
      >
        <ListGroupItem
          className={structureRowClass(
            { focused, tone: 'question' },
            'flex justify-between items-center question',
          )}
          {...structureRowAria(focused)}
          data-testid="structure-question-row"
          {...{ [STRUCTURE_ROW_ID_ATTRIBUTE]: question._id }}
          onClick={handleOnClick}
        >
          <div className="flex min-w-0 flex-1 items-center text-xs">
            <div className="flex min-w-0 flex-1 items-center">
              {!isDragOverlay && (
                <GripVertical
                  className={cn(
                    'drag-handle h-4 w-4 mr-1 transition-opacity',
                    'opacity-0 group-hover/row:opacity-100 group-focus-within/row:opacity-100 [@media(hover:none)]:opacity-100',
                    focused && 'opacity-100',
                  )}
                  data-testid="element-drag-handle"
                />
              )}
              {isContent ? (
                <ContentIcon className="h-4 w-4 mr-1 text-muted-foreground" />
              ) : (
                showQuestionDetails &&
                question.code && (
                  <Badge
                    variant="secondary"
                    className="question-code mr-1 py-0"
                  >
                    {question.code}
                  </Badge>
                )
              )}
              <span
                className="question-text min-w-0 flex-1 truncate"
                title={label}
              >
                {label}
              </span>
            </div>
          </div>
          {focused && !isDragOverlay && (
            <StructureRowMoveNav
              kind={isContent ? 'content' : 'question'}
              id={question._id}
            />
          )}
        </ListGroupItem>
      </SortableItem>
    )
  },
)

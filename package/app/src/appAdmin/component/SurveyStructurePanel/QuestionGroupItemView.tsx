import React from 'react'
import { Layers, ChevronDown, ChevronRight } from 'lucide-react'
import { SurveySection, SurveyElementBase } from 'veysur-common'

import { Badge } from 'component/shadcn/badge'
import { ListGroupItem } from 'component/shadcn/list-group'
import { stripHtml } from 'common'
import {
  useSurveyEditorFocus,
  useSurveyEditorStore,
  SURVEY_ENTITY_TYPE_SECTION,
} from 'appAdmin/component/SurveyEditor'

import { SortableItem } from './SortableItem'
import { StructureRowMoveNav } from './StructureRowMoveNav'
import { toGroupDndId } from './hook/dndId'
import { STRUCTURE_ROW_ID_ATTRIBUTE } from './hook/useRevealFocusedRow'
import { structureRowAria, structureRowClass } from './structureRowClass'

export interface QuestionGroupItemViewProps {
  questionGroup: SurveySection
  questions: SurveyElementBase[]
  isCollapsed?: boolean
  onToggleCollapse?: (groupId: string, e: React.MouseEvent) => void
  showQuestionCount?: boolean
  showQuestionDetails?: boolean
  isDragOverlay?: boolean
}

export const QuestionGroupItemView: React.FC<QuestionGroupItemViewProps> =
  React.memo(
    function QuestionGroupItemView({
      questionGroup,
      questions,
      isCollapsed = false,
      onToggleCollapse,
      showQuestionCount = false,
      showQuestionDetails = false,
      isDragOverlay = false,
    }) {
      const langEditing = useSurveyEditorStore((state) => state.langEditing)
      const langDefault = useSurveyEditorStore((state) => state.langDefault)
      const defaults = useSurveyEditorStore((state) => state.defaults)
      const scrollToEntity = useSurveyEditorStore(
        (state) => state.scrollToEntity,
      )
      const { surveyFocus, setSurveyFocus } = useSurveyEditorFocus()
      const hasQuestions = questions.length > 0

      const groupName = stripHtml(
        questionGroup.name.getLang(langEditing, langDefault),
      )

      const focused =
        surveyFocus?.entityType == SURVEY_ENTITY_TYPE_SECTION &&
        surveyFocus?.id == questionGroup._id

      const handleGroupClick = () => {
        setSurveyFocus({
          entityType: SURVEY_ENTITY_TYPE_SECTION,
          id: questionGroup._id,
        })
        const survey = useSurveyEditorStore.getState().survey
        if (!survey) return
        const presentation = survey.getPresentation(defaults)
        scrollToEntity(
          SURVEY_ENTITY_TYPE_SECTION,
          questionGroup._id,
          survey,
          presentation,
        )
      }

      return (
        <SortableItem
          id={toGroupDndId(questionGroup._id)}
          data={{ type: SURVEY_ENTITY_TYPE_SECTION }}
          isDragOverlay={isDragOverlay}
        >
          <ListGroupItem
            className={structureRowClass(
              { focused, tone: 'group' },
              'pr-3 group group-item',
              {
                'has-questions': hasQuestions,
              },
            )}
            {...structureRowAria(focused)}
            {...{ [STRUCTURE_ROW_ID_ATTRIBUTE]: questionGroup._id }}
            onClick={handleGroupClick}
          >
            <div className="flex justify-between items-center group-title">
              <div className="flex min-w-0 grow justify-between" role="button">
                <div className="flex min-w-0 grow items-center text-xs">
                  {!isDragOverlay && (
                    <Layers
                      className="drag-handle h-4 w-4 mr-1"
                      data-testid="section-drag-handle"
                    />
                  )}
                  {showQuestionDetails && questionGroup.code && (
                    <Badge variant="outline" className="mr-1 py-0 group-count">
                      {questionGroup.code}
                    </Badge>
                  )}
                  <span
                    className="group-name min-w-0 flex-1 truncate"
                    data-testid="section-name"
                    title={groupName}
                  >
                    {groupName}
                  </span>
                </div>
                {showQuestionCount && hasQuestions && (
                  <Badge
                    variant="secondary"
                    className="mx-1 py-0 question-count"
                  >
                    {questions.length}
                  </Badge>
                )}
              </div>
              <div className="flex items-center">
                {focused && !isDragOverlay && (
                  <StructureRowMoveNav kind="group" id={questionGroup._id} />
                )}
                {hasQuestions && onToggleCollapse && (
                  <div
                    className="collapse-toggle"
                    onClick={(e) => onToggleCollapse(questionGroup._id, e)}
                    role="button"
                    title={
                      isCollapsed ? 'Expand questions' : 'Collapse questions'
                    }
                  >
                    {isCollapsed ? (
                      <ChevronRight className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </div>
                )}
              </div>
            </div>
          </ListGroupItem>
        </SortableItem>
      )
    },
    (prev, next) =>
      prev.questionGroup === next.questionGroup &&
      prev.isCollapsed === next.isCollapsed &&
      prev.onToggleCollapse === next.onToggleCollapse &&
      prev.showQuestionCount === next.showQuestionCount &&
      prev.showQuestionDetails === next.showQuestionDetails &&
      prev.isDragOverlay === next.isDragOverlay &&
      prev.questions.length === next.questions.length &&
      prev.questions.every((q, i) => q === next.questions[i]),
  )

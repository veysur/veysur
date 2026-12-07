import React from 'react'
import { MessageSquare } from 'lucide-react'
import { Survey } from 'veysur-common'

import { ListGroupItem } from 'component/shadcn/list-group'
import {
  useSurveyEditorFocus,
  useSurveyEditorStore,
  SURVEY_ENTITY_TYPE_WELCOME,
} from 'appAdmin/component/SurveyEditor'

import { structureRowAria, structureRowClass } from './structureRowClass'

export interface SurveyWelcomeItemViewProps {
  survey: Survey
}

export const SurveyWelcomeItemView: React.FC<SurveyWelcomeItemViewProps> = ({
  survey,
}) => {
  const { surveyFocus, setSurveyFocus } = useSurveyEditorFocus()
  const defaults = useSurveyEditorStore((state) => state.defaults)
  const scrollToEntity = useSurveyEditorStore((state) => state.scrollToEntity)

  const handleOnClick = () => {
    setSurveyFocus({
      entityType: SURVEY_ENTITY_TYPE_WELCOME,
    })
    const presentation = survey.getPresentation(defaults)
    scrollToEntity(SURVEY_ENTITY_TYPE_WELCOME, undefined, survey, presentation)
  }

  const focused = surveyFocus?.entityType === SURVEY_ENTITY_TYPE_WELCOME

  return (
    <ListGroupItem
      className={structureRowClass(
        { focused, tone: 'bookend' },
        'flex justify-between items-center survey-welcome',
      )}
      {...structureRowAria(focused)}
      onClick={handleOnClick}
    >
      <div className="flex items-center gap-1.5">
        <MessageSquare className="h-4 w-4" aria-hidden="true" />
        <span>Welcome</span>
      </div>
    </ListGroupItem>
  )
}

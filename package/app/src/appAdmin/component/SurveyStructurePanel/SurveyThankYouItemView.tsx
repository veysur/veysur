import React from 'react'
import { PartyPopper } from 'lucide-react'
import { Survey } from 'veysur-common'

import { cn } from 'common/cn'
import { ListGroupItem } from 'component/shadcn/list-group'
import {
  useSurveyEditorFocus,
  useSurveyEditorStore,
  SURVEY_ENTITY_TYPE_THANK_YOU,
} from 'appAdmin/component/SurveyEditor'

import { structureRowAria } from './structureRowClass'

export interface SurveyThankYouItemViewProps {
  survey: Survey
}

export const SurveyThankYouItemView: React.FC<SurveyThankYouItemViewProps> = ({
  survey,
}) => {
  const { surveyFocus, setSurveyFocus } = useSurveyEditorFocus()
  const defaults = useSurveyEditorStore((state) => state.defaults)
  const scrollToEntity = useSurveyEditorStore((state) => state.scrollToEntity)

  const handleGroupClick = () => {
    setSurveyFocus({
      entityType: SURVEY_ENTITY_TYPE_THANK_YOU,
    })
    const presentation = survey.getPresentation(defaults)
    scrollToEntity(
      SURVEY_ENTITY_TYPE_THANK_YOU,
      undefined,
      survey,
      presentation,
    )
  }

  const focused = surveyFocus?.entityType === SURVEY_ENTITY_TYPE_THANK_YOU

  return (
    <ListGroupItem
      className={cn(
        'cursor-pointer border-0 border-l-4 transition-colors text-xs flex justify-between items-center',
        focused
          ? 'border-primary bg-editor-focus font-medium text-foreground'
          : 'border-transparent text-muted-foreground',
      )}
      {...structureRowAria(focused)}
      onClick={handleGroupClick}
    >
      <div className="flex items-center gap-1.5">
        <PartyPopper className="h-4 w-4" aria-hidden="true" />
        <span>Thank you</span>
      </div>
    </ListGroupItem>
  )
}

import React from 'react'
import { History } from 'lucide-react'

import {
  SurveyEditorNavContainer,
  SurveyPageContent,
  useSurveyEditorStore,
} from 'appAdmin/component/SurveyEditor'
import { SurveyEditorPublish } from 'appAdmin/component/SurveyEditorPublish'
import { SurveyVersionHistory } from 'appAdmin/component/SurveyVersion'
import { PageHeader } from 'component/PageHeader'
import { usePageTitle } from 'hook'

export const PageSurveyEditHistory: React.FC = () => {
  const survey = useSurveyEditorStore((state) => state.survey)

  usePageTitle(`History - ${survey?.name || 'Loading...'}`, {
    suffix: 'Veysur Admin',
  })

  return (
    <SurveyEditorNavContainer
      surveyName={survey?.name}
      headerActions={<SurveyEditorPublish />}
    >
      <SurveyPageContent
        showBackButton={false}
        pageHeader={
          <PageHeader
            icon={History}
            title="Version History"
            description="Timeline of saved draft versions. Restoring applies a version as a new change and keeps the history intact."
            maxWidth="max-w-none"
            showBack={false}
          />
        }
      >
        <SurveyVersionHistory surveyId={survey?._id} />
      </SurveyPageContent>
    </SurveyEditorNavContainer>
  )
}

export default PageSurveyEditHistory

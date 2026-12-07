import React from 'react'

import { Skeleton } from 'component/shadcn/skeleton'
import { SurveyEditorNavContainer } from 'appAdmin/component/SurveyEditor/SurveyEditorNavContainer'
import { SurveyEditorPlaceholder } from 'appAdmin/component/SurveyEditor'
import { SurveyEditorCanvas } from 'appAdmin/component/SurveyEditor/SurveyEditorCanvas'

const SkeletonHeaderBar: React.FC = () => (
  <div className="z-40 bg-sidebar border-b py-2">
    <div className="px-4">
      <div className="flex justify-between items-center">
        <div className="flex items-center space-x-2">
          <Skeleton className="h-7 w-7 lg:hidden" />
          <Skeleton className="h-6 w-48" />
        </div>
        <Skeleton className="h-7 w-24" />
      </div>
    </div>
  </div>
)

export const PageSurveyEditSkeleton: React.FC = () => (
  <div className="h-screen overflow-hidden max-w-full">
    <SurveyEditorNavContainer headerBar={() => <SkeletonHeaderBar />}>
      <SurveyEditorCanvas>
        <SurveyEditorPlaceholder />
      </SurveyEditorCanvas>
    </SurveyEditorNavContainer>
  </div>
)

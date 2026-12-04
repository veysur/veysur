import React from 'react'

interface SurveyEditorSheetProps {
  id?: string
  onClick?: React.MouseEventHandler<HTMLDivElement>
  children: React.ReactNode
}

/** The editor's scrolling canvas, with the survey on a sheet of paper. */
export const SurveyEditorSheet: React.FC<SurveyEditorSheetProps> = ({
  id,
  onClick,
  children,
}) => (
  <div
    id={id}
    className="flex-1 overflow-auto overflow-x-hidden bg-editor-canvas md:px-4 md:pt-4"
    onClick={onClick}
  >
    <div className="mx-auto w-full max-w-4xl box-border min-h-full bg-card md:rounded-t-xl md:border md:border-b-0 md:shadow-sm">
      {children}
    </div>
  </div>
)

import React from 'react'

interface SurveyEditorCanvasProps {
  id?: string
  onClick?: React.MouseEventHandler<HTMLDivElement>
  children: React.ReactNode
}

/** The editor's scrolling canvas; the survey sits flat on it, as in Preview. */
export const SurveyEditorCanvas: React.FC<SurveyEditorCanvasProps> = ({
  id,
  onClick,
  children,
}) => (
  <div
    id={id}
    className="flex-1 overflow-auto overflow-x-hidden bg-background"
    onClick={onClick}
  >
    <div className="mx-auto w-full max-w-4xl box-border min-h-full">
      {children}
    </div>
  </div>
)

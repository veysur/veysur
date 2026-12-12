import React from 'react'

export interface RatingEndLabelsProps {
  first?: string
  last?: string
}

// The labels of a scale that names only its ends, at the left and right edges
// of the row as the editor shows them
export const RatingEndLabels: React.FC<RatingEndLabelsProps> = ({
  first,
  last,
}) =>
  first || last ? (
    <div className="text-muted-foreground flex items-end justify-between gap-4 text-xs leading-tight">
      <span className="min-w-0 flex-1 break-normal text-left">{first}</span>
      <span className="min-w-0 flex-1 break-normal text-right">{last}</span>
    </div>
  ) : null

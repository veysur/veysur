import React from 'react'

import { QUESTION_TYPE_POINT_5, QUESTION_TYPE_POINT_10 } from 'veysur-common'

import { QuestionTypeProps } from '../QuestionTypeProps'
import { RatingEndLabels } from './RatingEndLabels'
import { useRatingSelection } from './useRatingSelection'
import {
  getRatingPointLabel,
  hasMiddlePointLabel,
  POINT_SCALE_LAYOUT,
  pointColumnStyle,
  getSpreadColumn,
  spreadColumnStyle,
} from './ratingScaleLabels'

export interface MultipleChoicePointScaleProps extends QuestionTypeProps {
  pointCount: number
  hideLabels?: boolean
  /** Defaults to spreading when a middle point shows a label */
  spreadPoints?: boolean
}

export const MultipleChoicePointScale: React.FC<
  MultipleChoicePointScaleProps
> = ({
  value,
  onChange,
  pointCount,
  question,
  lang,
  langDefault,
  hideLabels,
  spreadPoints,
}) => {
  const {
    selectedValue,
    displayValue,
    handleClick,
    handleMouseEnter,
    handleMouseLeave,
    handleKeyDown,
  } = useRatingSelection(value, pointCount, onChange)

  // Buttons fill their shrinkable column; smaller text for 10+ points
  const buttonSizeClass =
    pointCount >= 10 ? 'w-full aspect-square text-sm' : 'w-full aspect-square'
  const { columnWidth, gapClassName, rowMaxWidthClassName } =
    POINT_SCALE_LAYOUT[
      pointCount >= 10 ? QUESTION_TYPE_POINT_10 : QUESTION_TYPE_POINT_5
    ]
  const isSpread =
    spreadPoints ??
    (!hideLabels && hasMiddlePointLabel(question, lang, langDefault))

  return (
    <div
      className={`flex flex-col gap-2 ${isSpread ? '' : rowMaxWidthClassName}`}
    >
      {!hideLabels && !isSpread && (
        <RatingEndLabels
          first={getRatingPointLabel(question, 0, lang, langDefault)}
          last={getRatingPointLabel(
            question,
            pointCount - 1,
            lang,
            langDefault,
          )}
        />
      )}
      <div
        className={`flex flex-nowrap items-end ${gapClassName}`}
        role="radiogroup"
        aria-label={`${pointCount} point rating`}
      >
        {Array.from({ length: pointCount }, (_, index) => {
          const pointNumber = index + 1
          const isSelected = selectedValue === pointNumber
          const isHovered = displayValue === pointNumber
          const pointLabel = getRatingPointLabel(
            question,
            index,
            lang,
            langDefault,
          )

          const column = isSpread ? getSpreadColumn(index, pointCount) : null

          return (
            <div
              key={pointNumber}
              className={`flex min-w-0 flex-col gap-1 ${column?.className ?? 'items-center'}`}
              style={
                column
                  ? spreadColumnStyle(column, columnWidth)
                  : pointColumnStyle(columnWidth)
              }
            >
              {!hideLabels && isSpread && pointLabel && (
                <span className="text-muted-foreground w-full text-xs leading-tight break-normal line-clamp-2 overflow-hidden">
                  {pointLabel}
                </span>
              )}
              <button
                type="button"
                role="radio"
                aria-checked={isSelected}
                aria-label={
                  pointLabel ||
                  `${pointNumber} point${pointNumber === 1 ? '' : 's'}`
                }
                tabIndex={0}
                style={{ maxWidth: columnWidth }}
                className={`${buttonSizeClass} rounded-full border-2 flex items-center justify-center font-semibold transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 hover:scale-110 active:scale-95 ${
                  isSelected
                    ? 'bg-primary text-primary-foreground border-primary'
                    : isHovered
                      ? 'bg-muted border-primary text-foreground'
                      : 'bg-background border-muted-foreground/30 text-muted-foreground'
                }`}
                onClick={() => handleClick(pointNumber)}
                onMouseEnter={() => handleMouseEnter(pointNumber)}
                onMouseLeave={handleMouseLeave}
                onKeyDown={(e) => handleKeyDown(e, pointNumber)}
              >
                {pointNumber}
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}

import React from 'react'
import { Star } from 'lucide-react'

import { QUESTION_TYPE_STAR_RATING } from 'veysur-common'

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

const STAR_COUNT = 5

export interface MultipleChoiceStarRatingProps extends QuestionTypeProps {
  hideLabels?: boolean
  /** Defaults to spreading when a middle star shows a label */
  spreadPoints?: boolean
}

export const MultipleChoiceStarRating: React.FC<
  MultipleChoiceStarRatingProps
> = ({
  value,
  onChange,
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
  } = useRatingSelection(value, STAR_COUNT, onChange)

  const { columnWidth, rowMaxWidthClassName } =
    POINT_SCALE_LAYOUT[QUESTION_TYPE_STAR_RATING]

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
            STAR_COUNT - 1,
            lang,
            langDefault,
          )}
        />
      )}
      <div
        className="flex items-end gap-1"
        role="radiogroup"
        aria-label="Star rating"
      >
        {Array.from({ length: STAR_COUNT }, (_, index) => {
          const starNumber = index + 1
          const isFilled = displayValue !== null && starNumber <= displayValue
          const isSelected =
            selectedValue !== null && starNumber <= selectedValue
          const starLabel = getRatingPointLabel(
            question,
            index,
            lang,
            langDefault,
          )

          const column = isSpread ? getSpreadColumn(index, STAR_COUNT) : null

          return (
            <div
              key={starNumber}
              className={`flex min-w-0 flex-col gap-1 ${column?.className ?? 'items-center'}`}
              style={
                column
                  ? spreadColumnStyle(column, columnWidth)
                  : pointColumnStyle(columnWidth)
              }
            >
              {!hideLabels && isSpread && starLabel && (
                <span className="text-muted-foreground w-full text-xs leading-tight break-normal">
                  {starLabel}
                </span>
              )}
              <button
                type="button"
                role="radio"
                aria-checked={isSelected}
                aria-label={
                  starLabel ||
                  `${starNumber} star${starNumber === 1 ? '' : 's'}`
                }
                tabIndex={0}
                className="p-1 rounded transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 hover:scale-110 active:scale-95"
                onClick={() => handleClick(starNumber)}
                onMouseEnter={() => handleMouseEnter(starNumber)}
                onMouseLeave={handleMouseLeave}
                onKeyDown={(e) => handleKeyDown(e, starNumber)}
              >
                <Star
                  className={`w-8 h-8 transition-colors duration-150 ${
                    isFilled
                      ? 'fill-primary text-primary'
                      : 'fill-transparent text-muted-foreground/40'
                  }`}
                />
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}

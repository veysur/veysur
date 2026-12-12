import {
  SurveyQuestion,
  QUESTION_TYPE_STAR_RATING,
  QUESTION_TYPE_POINT_5,
  QUESTION_TYPE_POINT_10,
} from 'veysur-common'

// Point-scale parts (star/point5/point10) share a single set of point labels
// stored once on the parent question as answerOptions - see
// `questionType/pointScale.ts` - rather than per point.
export const getRatingPointLabel = (
  question: SurveyQuestion,
  index: number,
  lang: string,
  langDefault: string,
): string | undefined =>
  question?.answerOptions?.[index]?.label?.getLang(lang, langDefault)

export const hasMiddlePointLabel = (
  question: SurveyQuestion,
  lang: string,
  langDefault: string,
): boolean =>
  (question?.answerOptions ?? [])
    .slice(1, -1)
    .some((option) => Boolean(option.label?.getLang(lang, langDefault)))

// Columns of a scale that labels more than its ends: room for a few words above
// each point, with the controls at their usual size. The end columns align
// outwards so the row starts and ends on its controls, not on padding. Their
// width, (6rem + the 2.5rem control) / 2, keeps the controls evenly spaced.
// On a narrow screen the end columns must not squeeze their control smaller than
// the ones between them
export const spreadColumnStyle = (
  column: ReturnType<typeof getSpreadColumn>,
  controlWidth: string,
) => ({
  ...pointColumnStyle(column.width),
  minWidth: column.align === 'center' ? undefined : controlWidth,
})

export const getSpreadColumn = (index: number, count: number) => {
  if (index === 0) {
    return {
      width: '4.25rem',
      align: 'left',
      className: 'items-start text-left',
    } as const
  }
  if (index === count - 1) {
    return {
      width: '4.25rem',
      align: 'right',
      className: 'items-end text-right',
    } as const
  }
  return {
    width: '6rem',
    align: 'center',
    className: 'items-center text-center',
  } as const
}

// Column width/gap for each point-scale type's point buttons, shared between
// each control's own rendering and QuestionTypeMultiPart's shared labels
// header so the header columns stay aligned with the rows underneath.
// Columns shrink (never wrap) when the row is narrower than the sum of widths.
// `rowMaxWidthClassName` is that sum plus the gaps, for anything that has to be
// as wide as the row; the row can't be measured with `w-fit`, as its columns
// have no intrinsic width.
export const pointColumnStyle = (columnWidth: string) => ({
  flex: `0 1 ${columnWidth}`,
})

export const POINT_SCALE_LAYOUT: Record<
  string,
  { columnWidth: string; gapClassName: string; rowMaxWidthClassName: string }
> = {
  [QUESTION_TYPE_STAR_RATING]: {
    columnWidth: '2.5rem',
    gapClassName: 'gap-1',
    rowMaxWidthClassName: 'max-w-[13.5rem]',
  },
  [QUESTION_TYPE_POINT_5]: {
    columnWidth: '2.5rem',
    gapClassName: 'gap-1 sm:gap-2',
    rowMaxWidthClassName: 'max-w-[13.5rem] sm:max-w-[14.5rem]',
  },
  [QUESTION_TYPE_POINT_10]: {
    columnWidth: '2rem',
    gapClassName: 'gap-1 sm:gap-2',
    rowMaxWidthClassName: 'max-w-[22.25rem] sm:max-w-[24.5rem]',
  },
}

import React from 'react'
import { useTranslation } from 'react-i18next'

import { BadgeRequired } from './BadgeRequired'

/** Key for the quiet marker, shown once above the questions. */
export const RequiredKey: React.FC = () => {
  const { t } = useTranslation('app-survey')

  return (
    <p
      className="required-key mb-4 flex items-center gap-1 text-xs text-muted-foreground"
      data-testid="required-key"
    >
      <BadgeRequired />
      <span>{t('question.requiredKey', { defaultValue: 'required' })}</span>
    </p>
  )
}

import React from 'react'
import {
  isSurveyContent,
  isSurveyQuestion,
  type Survey,
  type SurveyParticipantAttributeLanguageData,
  type SurveySection,
} from 'veysur-common'

import { Alert, AlertDescription } from 'component/shadcn/alert'
import { Badge } from 'component/shadcn/badge'
import { Button } from 'component/shadcn/button'
import { Skeleton } from 'component/shadcn/skeleton'

import { useSurveyVersionGet } from './hook'

type Props = {
  surveyId?: string
  versionId?: string
}

const textOf = (
  value:
    | { getLang: (language: string, fallback?: string) => string }
    | null
    | undefined,
  language: string,
  defaultLanguage: string,
): string => (value ? value.getLang(language, defaultLanguage) : '')

const attributeLabel = (
  labelsByLanguage: Record<
    string,
    Record<string, SurveyParticipantAttributeLanguageData>
  >,
  name: string,
  language: string,
  defaultLanguage: string,
): string => {
  const direct = labelsByLanguage[language]?.[name]?.label
  if (direct) return direct
  const fallback = labelsByLanguage[defaultLanguage]?.[name]?.label
  if (fallback) return fallback
  for (const record of Object.values(labelsByLanguage)) {
    if (record[name]?.label) return record[name].label!
  }
  return name
}

const SectionPreview: React.FC<{
  survey: Survey
  section: SurveySection
  language: string
  defaultLanguage: string
}> = ({ survey, section, language, defaultLanguage }) => {
  const elements = survey.elements.getBySectionId(section._id)
  return (
    <section className="space-y-3">
      <h3 className="text-sm font-semibold">
        {textOf(section.name, language, defaultLanguage) || section.code}
      </h3>
      {textOf(section.desc, language, defaultLanguage) && (
        <p className="text-xs text-muted-foreground">
          {textOf(section.desc, language, defaultLanguage)}
        </p>
      )}
      {elements.length === 0 && (
        <p className="text-xs text-muted-foreground">No elements</p>
      )}
      <ul className="space-y-3">
        {elements.map((element) => {
          if (isSurveyContent(element)) {
            return (
              <li key={element._id} className="rounded-md border p-3">
                <div className="text-xs text-muted-foreground">Content</div>
                <p className="text-sm">
                  {textOf(element.text, language, defaultLanguage) ||
                    element.code}
                </p>
              </li>
            )
          }
          if (!isSurveyQuestion(element)) return null
          const title =
            textOf(element.text, language, defaultLanguage) || element.code
          const detail = textOf(element.detail, language, defaultLanguage)
          return (
            <li key={element._id} className="rounded-md border p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium">{title}</span>
                <Badge variant="outline">{element.type}</Badge>
                {element.attributes?.required ? (
                  <Badge variant="outline">Required</Badge>
                ) : null}
              </div>
              {detail && (
                <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
              )}
              {element.answerOptions && element.answerOptions.length > 0 && (
                <ul className="mt-2 list-disc pl-5 text-xs">
                  {element.answerOptions.map((option) => (
                    <li key={option._id}>
                      {textOf(option.label, language, defaultLanguage) ||
                        option.code}
                    </li>
                  ))}
                </ul>
              )}
              {element.subquestions && element.subquestions.length > 0 && (
                <ul className="mt-2 space-y-1 text-xs">
                  {element.subquestions.map((subquestion) => (
                    <li key={subquestion._id}>
                      <span className="font-medium">
                        {textOf(subquestion.text, language, defaultLanguage) ||
                          subquestion.code}
                      </span>
                      {textOf(
                        subquestion.detail,
                        language,
                        defaultLanguage,
                      ) && (
                        <span className="text-muted-foreground">
                          {' '}
                          -{' '}
                          {textOf(
                            subquestion.detail,
                            language,
                            defaultLanguage,
                          )}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export const VersionPreview: React.FC<Props> = ({ surveyId, versionId }) => {
  const {
    survey,
    participantAttributes,
    participantAttributesByLanguage,
    hasContent,
    isMissingData,
    isLoading,
    isError,
    error,
    refetch,
  } = useSurveyVersionGet(surveyId, versionId)

  if (isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    )
  }

  if (isError) {
    return (
      <Alert variant="destructive">
        <AlertDescription className="space-y-2">
          <p>{error || 'Could not load version content.'}</p>
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            Retry
          </Button>
        </AlertDescription>
      </Alert>
    )
  }

  if (isMissingData || !hasContent || !survey) {
    return (
      <Alert variant="warning">
        <AlertDescription>
          Version content is no longer available
        </AlertDescription>
      </Alert>
    )
  }

  const defaultLanguage = survey.language?.default || 'en'
  const language = defaultLanguage
  const title = textOf(survey.title, language, defaultLanguage)
  const sections = [
    survey.sections.welcome(),
    ...survey.sections.groups(),
    survey.sections.thankYou(),
  ].filter((section): section is SurveySection => Boolean(section))

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-base font-semibold">{title || survey.name}</h2>
        <p className="text-xs text-muted-foreground">
          Read-only preview in {language}
        </p>
      </div>
      {sections.map((section) => (
        <SectionPreview
          key={section._id}
          survey={survey}
          section={section}
          language={language}
          defaultLanguage={defaultLanguage}
        />
      ))}
      {participantAttributes.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold">Participant attributes</h3>
          <ul className="space-y-2">
            {participantAttributes.map((attribute) => (
              <li
                key={attribute.name}
                className="flex flex-wrap items-center gap-2 rounded-md border p-2 text-xs"
              >
                <span className="font-medium">
                  {attributeLabel(
                    participantAttributesByLanguage,
                    attribute.name,
                    language,
                    defaultLanguage,
                  )}
                </span>
                {attribute.required && (
                  <Badge variant="outline">Required</Badge>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

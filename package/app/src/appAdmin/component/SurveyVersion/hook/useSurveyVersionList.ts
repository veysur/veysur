import { useEffect, useMemo, useState } from 'react'
import { useAuthdQuery } from 'hook/useAuthdQuery'
import {
  SurveyVersion,
  SurveyVersionKind,
  SurveyVersionPinnedReason,
} from 'veysur-common'

import { getSurveyVersionApi } from 'appAdmin/component/Survey'
import { KEY_STATE_SURVEY_VERSION_LIST } from 'appAdmin/common'

export type UseSurveyVersionListParams = {
  surveyId?: string
  page?: number
  perPage?: number
  kind?: SurveyVersionKind | ''
  search?: string
  actorId?: string
  pinnedOnly?: boolean
}

export type SurveyVersionWithMeta = SurveyVersion & {
  pinnedReason?: SurveyVersionPinnedReason
}

type AccumulatedPages = {
  filterKey: string
  pages: Record<number, SurveyVersion[]>
}

export function useSurveyVersionList(
  surveyIdOrParams?: string | UseSurveyVersionListParams,
  optionsOrPerPage?: number | Omit<UseSurveyVersionListParams, 'surveyId'>,
) {
  const params: UseSurveyVersionListParams =
    typeof surveyIdOrParams === 'string'
      ? {
          surveyId: surveyIdOrParams,
          page: 1,
          perPage: typeof optionsOrPerPage === 'number' ? optionsOrPerPage : 20,
          ...(typeof optionsOrPerPage === 'object' ? optionsOrPerPage : {}),
        }
      : (surveyIdOrParams ?? {})
  const surveyId = params.surveyId
  const page = params.page ?? 1
  const perPage = params.perPage ?? 20
  const kind = params.kind || undefined
  const search = params.search || undefined
  const actorId = params.actorId || undefined
  const pinnedOnly = params.pinnedOnly || false

  const filterKey = [surveyId, perPage, kind, search, actorId, pinnedOnly].join(
    '|',
  )

  const { data, isError, isLoading, isFetching, error, refetch } =
    useAuthdQuery({
      enabled: !!surveyId,
      queryKey: [
        KEY_STATE_SURVEY_VERSION_LIST,
        surveyId,
        page,
        perPage,
        kind,
        search,
        actorId,
        pinnedOnly,
      ],
      queryFn: async () => {
        if (!surveyId) throw new Error('Invalid survey ID')
        return getSurveyVersionApi().getAll(surveyId, page, perPage, {
          kind,
          search,
          actorId,
          pinnedOnly,
        })
      },
      refetchOnMount: 'always',
    })

  const [accumulated, setAccumulated] = useState<AccumulatedPages>({
    filterKey: '',
    pages: {},
  })

  const dataVersions = useMemo<SurveyVersionWithMeta[]>(
    () =>
      data?.versions?.map(
        (version) => new SurveyVersion(version) as SurveyVersionWithMeta,
      ) ?? [],
    [data],
  )

  useEffect(() => {
    if (!data || !surveyId) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- accumulating pages for Load more is an external-data sync
    setAccumulated((previous) => {
      if (previous.filterKey !== filterKey) {
        return { filterKey, pages: { [page]: dataVersions } }
      }
      return {
        filterKey,
        pages: { ...previous.pages, [page]: dataVersions },
      }
    })
  }, [data, dataVersions, filterKey, page, surveyId])

  const versions = useMemo<SurveyVersionWithMeta[]>(() => {
    const base = accumulated.filterKey === filterKey ? accumulated.pages : {}
    const pages: Record<number, SurveyVersionWithMeta[]> = {
      ...base,
      [page]: dataVersions,
    }
    const seen = new Set<string>()
    const merged: SurveyVersionWithMeta[] = []
    for (const pageNumber of Object.keys(pages)
      .map(Number)
      .sort((a, b) => a - b)) {
      for (const version of pages[pageNumber] ?? []) {
        if (seen.has(version._id)) continue
        seen.add(version._id)
        merged.push(version)
      }
    }
    return merged
  }, [accumulated, dataVersions, filterKey, page])

  return {
    versions,
    versionCount: data?.versionCount ?? 0,
    retention: data?.retention,
    isLoading,
    isFetching,
    isError,
    error: error instanceof Error ? error.message : null,
    refetch,
  }
}

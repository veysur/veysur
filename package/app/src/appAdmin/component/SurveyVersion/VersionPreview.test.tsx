import { fireEvent, render, screen } from '@testing-library/react'
import { L10n, Survey } from 'veysur-common'

import { VersionPreview } from './VersionPreview'
import { useSurveyVersionGet } from './hook'

jest.mock('./hook', () => ({
  useSurveyVersionGet: jest.fn(),
}))

const mockUseSurveyVersionGet = jest.mocked(useSurveyVersionGet)

const baseHookResult = {
  version: null,
  survey: null,
  languages: [],
  participantAttributes: [],
  participantAttributesByLanguage: {},
  hasContent: false,
  isMissingData: false,
  isLoading: false,
  isError: false,
  error: null,
  refetch: jest.fn(),
}

describe('VersionPreview', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('renders a loading skeleton', () => {
    mockUseSurveyVersionGet.mockReturnValue({
      ...baseHookResult,
      isLoading: true,
    })

    const { container } = render(
      <VersionPreview surveyId="S1" versionId="V1" />,
    )
    expect(
      container.querySelectorAll('[data-slot="skeleton"]').length,
    ).toBeGreaterThan(0)
  })

  it('reports missing version content explicitly', () => {
    mockUseSurveyVersionGet.mockReturnValue({
      ...baseHookResult,
      isMissingData: true,
    })

    render(<VersionPreview surveyId="S1" versionId="V1" />)
    expect(
      screen.getByText('Version content is no longer available'),
    ).toBeInTheDocument()
  })

  it('shows an error with retry', () => {
    const refetch = jest.fn()
    mockUseSurveyVersionGet.mockReturnValue({
      ...baseHookResult,
      isError: true,
      error: 'Could not load',
      refetch,
    })

    render(<VersionPreview surveyId="S1" versionId="V1" />)
    expect(screen.getByText('Could not load')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(refetch).toHaveBeenCalled()
  })

  it('renders a read-only outline of the version content', () => {
    const survey = new Survey({
      _id: 'S1',
      title: { en: 'Customer survey' },
      language: { default: 'en' },
      sections: [
        {
          _id: 'g1',
          kind: 'group',
          code: 'G1',
          name: { en: 'About you' },
          surveyId: 'S1',
          createdById: 'U1',
        },
      ],
      elements: [
        {
          _id: 'q1',
          kind: 'question',
          type: 'choice',
          code: 'Q1',
          sectionId: 'g1',
          text: { en: 'Favourite colour' },
          surveyId: 'S1',
          createdById: 'U1',
          answerOptions: [
            {
              _id: 'a1',
              code: 'A1',
              label: new L10n({ en: 'Blue' }),
            },
          ],
        },
      ],
    })
    mockUseSurveyVersionGet.mockReturnValue({
      ...baseHookResult,
      survey,
      hasContent: true,
      participantAttributes: [
        { name: 'department', required: true, internal: false, example: null },
      ],
      participantAttributesByLanguage: {
        en: { department: { label: 'Department' } },
      },
    })

    render(<VersionPreview surveyId="S1" versionId="V1" />)

    expect(screen.getByText('Customer survey')).toBeInTheDocument()
    expect(screen.getByText('About you')).toBeInTheDocument()
    expect(screen.getByText('Favourite colour')).toBeInTheDocument()
    expect(screen.getByText('Blue')).toBeInTheDocument()
    expect(screen.getByText('Department')).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })
})

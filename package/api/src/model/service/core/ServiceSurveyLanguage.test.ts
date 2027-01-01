import { DataSourceContext } from '@datacapy/om'

import { ServiceSurveyLanguage } from './ServiceSurveyLanguage'

jest.mock('model', () => ({}))

describe('ServiceSurveyLanguage', () => {
  it('writes with the supplied transaction context instead of opening its own', async () => {
    jest.useFakeTimers()
    const service = new ServiceSurveyLanguage()
    const findOne = jest.fn().mockResolvedValue(null)
    const insertOne = jest.fn().mockResolvedValue(undefined)
    const updateMany = jest.fn().mockResolvedValue(undefined)
    jest.spyOn(service, 'getRepo').mockReturnValue({
      findOne,
      insertOne,
      updateMany,
    } as never)
    const context = new DataSourceContext()

    await service.upsertFields(
      'survey-1',
      'project-1',
      'en',
      { title: 'Hello' },
      context,
    )
    await service.removeEntityFields(
      'survey-1',
      'project-1',
      ['title'],
      context,
    )

    expect(findOne).toHaveBeenCalledWith(
      { surveyId: 'survey-1', languageCode: 'en' },
      { context },
    )
    expect(insertOne).toHaveBeenCalledWith(expect.anything(), { context })
    expect(updateMany).toHaveBeenCalledWith(
      { surveyId: 'survey-1' },
      expect.anything(),
      { context },
    )
    jest.useRealTimers()
  })
})

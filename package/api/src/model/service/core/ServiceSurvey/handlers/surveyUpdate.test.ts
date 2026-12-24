import { ServerErrorBadRequest } from '@datacapy/server'
import { Patch, PatchId } from 'veysur-common'

import { handleSurveyUpdate } from './surveyUpdate'
import { buildPatchContext } from 'test-utils/buildPatchContext'

describe('handleSurveyUpdate', () => {
  const buildPatch = (id: unknown): Patch => ({
    type: 'survey',
    action: 'update',
    id: id as PatchId,
    data: { title: { en: 'New title' }, sectionIds: [] },
  })

  it.each([
    ["another survey's id", 'survey-2'],
    ['a missing id', undefined],
    ['a query object', { $ne: null }],
  ])('rejects %s with a 400 before writing anything', async (_label, id) => {
    const { ctx, l10n, repos } = buildPatchContext()

    await expect(handleSurveyUpdate(buildPatch(id), ctx)).rejects.toThrow(
      ServerErrorBadRequest,
    )
    expect(repos.repoSurvey.updateOne).not.toHaveBeenCalled()
    expect(l10n.upsertFields).not.toHaveBeenCalled()
  })

  it('saves an update carrying the id of the survey in the URL', async () => {
    const { ctx, l10n, repos } = buildPatchContext()

    await handleSurveyUpdate(buildPatch('survey-1'), ctx)

    expect(repos.repoSurvey.updateOne).toHaveBeenCalledWith(
      { _id: 'survey-1' },
      expect.anything(),
      expect.anything(),
    )
    expect(l10n.upsertFields).toHaveBeenCalled()
  })
})

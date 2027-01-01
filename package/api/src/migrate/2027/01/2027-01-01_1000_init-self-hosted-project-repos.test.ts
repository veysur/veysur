import * as coreRepos from 'model/repo/core'

import InitSelfHostedProjectRepos from './2027-01-01_1000_init-self-hosted-project-repos'
import { CORE_PROJECT_REPOS } from '../../coreProjectRepos'
import { isSelfHosted } from 'config/edition'

jest.mock('config/edition', () => ({
  ...jest.requireActual('config/edition'),
  isSelfHosted: jest.fn(),
}))

describe('InitSelfHostedProjectRepos', () => {
  it('lists every core project repo', () => {
    const repoClassNames = Object.entries(coreRepos)
      .filter(([name]) => /^Repo[A-Z]/.test(name))
      .map(
        ([, RepoClass]) => new (RepoClass as new () => { getName(): string })(),
      )
      .map((repo) => repo.getName())
      .sort()

    expect([...CORE_PROJECT_REPOS].sort()).toEqual(repoClassNames)
  })

  it('skips outside self-hosted', async () => {
    jest.mocked(isSelfHosted).mockReturnValue(false)
    const modelManager = { getRepo: jest.fn() }

    await new InitSelfHostedProjectRepos().update(
      modelManager as never,
      undefined as never,
    )

    expect(modelManager.getRepo).not.toHaveBeenCalled()
  })

  it('creates every core project repo table and index', async () => {
    jest.mocked(isSelfHosted).mockReturnValue(true)
    const context = {}
    const createIndexes = jest.fn().mockResolvedValue(undefined)
    const modelManager = {
      getRepo: jest.fn((_name: string) => ({
        hasIndexes: () => true,
        createIndexes,
      })),
    }

    await new InitSelfHostedProjectRepos().update(
      modelManager as never,
      context as never,
    )

    expect(modelManager.getRepo.mock.calls.map(([name]) => name)).toEqual(
      CORE_PROJECT_REPOS,
    )
    expect(createIndexes).toHaveBeenCalledTimes(CORE_PROJECT_REPOS.length)
    expect(createIndexes).toHaveBeenCalledWith(context)
  })
})

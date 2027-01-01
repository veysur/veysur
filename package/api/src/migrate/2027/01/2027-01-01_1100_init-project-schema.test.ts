import InitProjectSchema from './2027-01-01_1100_init-project-schema'

describe('InitProjectSchema', () => {
  it('creates indexes for every core project repo', async () => {
    const context = {}
    const createIndexes = jest.fn().mockResolvedValue(undefined)
    const modelManager = {
      getRepo: jest.fn((_name: string) => ({
        hasIndexes: () => true,
        createIndexes,
      })),
    }

    const patch = new InitProjectSchema()
    expect(patch.dataSourceName).toBe('project')
    await patch.update(modelManager as never, context as never)

    expect(createIndexes).toHaveBeenCalledWith(context)
    expect(createIndexes).toHaveBeenCalledTimes(
      modelManager.getRepo.mock.calls.length,
    )
  })
})

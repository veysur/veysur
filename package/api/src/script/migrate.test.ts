jest.mock('model-manager', () => ({ modelManager: {}, composition: {} }))

import { resolveTargetGroups } from './migrate'

const selfHosted = () => ({
  resolveDataSourceName(role?: string) {
    if (!role) return 'account'
    return role === 'project' ? 'account' : role
  },
  getDataSource(name: string) {
    return name === 'account' ? { isDynamic: () => false } : undefined
  },
})

const cloud = () => ({
  resolveDataSourceName(role?: string) {
    if (!role) return 'account'
    if (role === 'account' || role === 'project') return role
    throw new Error(`Unknown datasource role "${role}"`)
  },
  getDataSource(name: string) {
    if (name === 'account') return { isDynamic: () => false }
    if (name === 'project') return { isDynamic: () => true }
    return undefined
  },
})

describe('resolveTargetGroups', () => {
  it('runs account and project streams on the single self-hosted target', () => {
    expect(
      resolveTargetGroups({ datasource: 'account' }, selfHosted()),
    ).toEqual([
      {
        dataSourceName: 'account',
        streams: [
          { name: 'account' },
          { name: 'project', legacyMetaTableName: 'migrationMetaProject' },
        ],
      },
    ])
  })

  it('runs only the account stream on the cloud account database', () => {
    expect(resolveTargetGroups({ datasource: 'account' }, cloud())).toEqual([
      { dataSourceName: 'account', streams: [{ name: 'account' }] },
    ])
  })

  it('keeps the cloud project stream on the dynamic project datasource', () => {
    expect(resolveTargetGroups({ datasource: 'project' }, cloud())).toEqual([
      { dataSourceName: 'project', streams: [{ name: 'project' }] },
    ])
  })

  it('resolves an explicit self-hosted project run to the static account target', () => {
    expect(
      resolveTargetGroups({ datasource: 'project' }, selfHosted()),
    ).toEqual([
      {
        dataSourceName: 'account',
        streams: [
          { name: 'project', legacyMetaTableName: 'migrationMetaProject' },
        ],
      },
    ])
  })

  it('does not resolve unknown roles', () => {
    const unknown = {
      resolveDataSourceName(role?: string): string {
        throw new Error(`Unknown datasource role "${role}"`)
      },
      getDataSource() {
        return undefined
      },
    }
    expect(() =>
      resolveTargetGroups({ datasource: 'project' }, unknown),
    ).toThrow('Unknown datasource role')
  })
})

import { mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

import { mysqlSslOptions } from './mysqlSsl'

describe('mysqlSslOptions', () => {
  let dir: string
  let caPath: string

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'mysql-ssl-'))
    caPath = join(dir, 'ca.crt')
    writeFileSync(caPath, 'PEM-CONTENT')
  })

  afterAll(() => {
    rmSync(dir, { recursive: true, force: true })
  })

  it('returns no options when MYSQL_SSL_CA is unset or blank', () => {
    expect(mysqlSslOptions({})).toEqual({})
    expect(mysqlSslOptions({ MYSQL_SSL_CA: '  ' })).toEqual({})
  })

  it('reads the CA and verifies the server by default', () => {
    expect(mysqlSslOptions({ MYSQL_SSL_CA: caPath })).toEqual({
      ssl: { ca: 'PEM-CONTENT', rejectUnauthorized: true },
    })
  })

  it('only disables verification for an explicit false', () => {
    expect(
      mysqlSslOptions({
        MYSQL_SSL_CA: caPath,
        MYSQL_SSL_REJECT_UNAUTHORIZED: 'false',
      }).ssl?.rejectUnauthorized,
    ).toBe(false)
    expect(
      mysqlSslOptions({
        MYSQL_SSL_CA: caPath,
        MYSQL_SSL_REJECT_UNAUTHORIZED: 'no',
      }).ssl?.rejectUnauthorized,
    ).toBe(true)
  })

  it('throws naming the path when the CA file is missing', () => {
    expect(() =>
      mysqlSslOptions({ MYSQL_SSL_CA: join(dir, 'missing.crt') }),
    ).toThrow(/MYSQL_SSL_CA could not be read from .*missing\.crt/)
  })
})

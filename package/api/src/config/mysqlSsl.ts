import { readFileSync } from 'fs'

export interface MysqlSslEnv {
  MYSQL_SSL_CA?: string
  MYSQL_SSL_REJECT_UNAUTHORIZED?: string
}

export interface MysqlSslOptions {
  ssl?: { ca: string; rejectUnauthorized: boolean }
}

/**
 * mysql2 `ssl` option from `MYSQL_SSL_CA` (path to a PEM file). Returns an empty
 * object when unset, so MySQL stays plain TCP. The server certificate and its
 * hostname are verified unless `MYSQL_SSL_REJECT_UNAUTHORIZED` is `false`.
 * Throws if the CA file cannot be read, so a bad mount stops the API at start-up
 * instead of silently falling back to an unverified connection.
 */
export function mysqlSslOptions(env: MysqlSslEnv): MysqlSslOptions {
  const caPath = env.MYSQL_SSL_CA?.trim()
  if (!caPath) return {}

  let ca: string
  try {
    ca = readFileSync(caPath, 'utf8')
  } catch (error) {
    throw new Error(
      `MYSQL_SSL_CA could not be read from ${caPath}: ${
        error instanceof Error ? error.message : String(error)
      }`,
      { cause: error },
    )
  }
  return {
    ssl: {
      ca,
      rejectUnauthorized: env.MYSQL_SSL_REJECT_UNAUTHORIZED !== 'false',
    },
  }
}

// Before the imports: under fake timers the schema captures a fake `Date`
// and rejects real documents.
jest.useRealTimers()

import { DataSourceMysql } from '@datacapy/server'
import { Collection } from '@datacapy/schema'
import { schemaManager } from 'veysur-common'

import { RepoUser } from '../repo/RepoUser'
import { ServicePassword } from './ServicePassword'
import { asPrivate } from 'test-utils/asPrivate'

/**
 * The attempt limit on password reset codes has to hold when guesses arrive in
 * parallel, which only a real database can show.
 */
describe('ServicePassword (MySQL integration)', () => {
  let repo: RepoUser
  let dataSource: DataSourceMysql
  let service: ServicePassword
  let email: string
  let userNumber = 0

  const code = '123456'
  const password = 'Str0ngP@ssw0rd!'

  const guess = (token: string) =>
    service.put({ email, token, password }).then(
      () => 'OK',
      (error: { ref?: string }) => error.ref,
    )

  beforeAll(async () => {
    dataSource = new DataSourceMysql({
      host: process.env.MYSQL_HOST || 'localhost',
      port: process.env.MYSQL_PORT ? Number(process.env.MYSQL_PORT) : 3306,
      user: process.env.MYSQL_USER || 'root',
      password: process.env.MYSQL_PASSWORD,
      database: 'veysurServicePasswordTest',
      ensureDatabase: true,
    })
    await dataSource.connect()

    repo = new RepoUser()
    repo.dataSource = dataSource
    repo.schema = schemaManager.getSchema('user')
    repo.schema.addConstructors({ Collection })

    try {
      await repo.drop()
    } catch (error) {
      if (!error.message?.includes("doesn't exist")) {
        throw error
      }
    }
    await repo.createIndexes()

    service = new ServicePassword()
    service.repos = { user: repo }
    const serviceEmail = { frequencyLimit: jest.fn(), send: jest.fn() }
    jest
      .spyOn(service, 'getService')
      .mockImplementation((() => serviceEmail) as typeof service.getService)
    asPrivate<ServicePassword, { modelManager: unknown }>(
      service,
    ).modelManager = { services: { eventLog: { log: jest.fn() } } }
    asPrivate<ServicePassword, { config: unknown }>(service).config = {
      model: {
        app: { bcryptSaltRounds: 4, passwordResetTokenTtlSeconds: 900 },
      },
    }
  })

  beforeEach(async () => {
    userNumber += 1
    email = `reset${userNumber}@example.com`
    await repo.insertOne({
      _id: `user_reset_${userNumber}`,
      email,
      nameFirst: 'Jane',
      nameLast: 'Doe',
      passwordMeta: {
        reset: {
          token: [
            {
              token: code,
              ttl: 900,
              createdAt: new Date(),
              expiresAt: new Date(Date.now() + 900 * 1000),
              failCount: 0,
            },
          ],
        },
      },
    })
  })

  afterAll(async () => {
    await dataSource.close()
  })

  const wrongGuesses = (count: number) =>
    Promise.all(
      Array.from({ length: count }, (_, i) => guess(String(200000 + i))),
    )

  it('limits attempts when guesses arrive in parallel', async () => {
    const results = await wrongGuesses(50)

    expect(await guess(code)).toBe('TOO_MANY_ATTEMPTS')
    expect(
      results.filter((ref) => ref === 'INVALID_TOKEN').length,
    ).toBeLessThanOrEqual(10)
  })

  it('accepts the correct code after 2 wrong guesses', async () => {
    expect(await guess('000000')).toBe('INVALID_TOKEN')
    expect(await guess('000001')).toBe('INVALID_TOKEN')
    expect(await guess(code)).toBe('OK')
  })

  it('does not restore attempts when a new code is issued', async () => {
    await wrongGuesses(10)

    await service.resetEmail({ email })

    expect(await guess(code)).toBe('TOO_MANY_ATTEMPTS')
  })

  // The inserted user has neither attempt field, like an existing account
  it('counts attempts on an account without the attempt fields', async () => {
    expect(await guess('000000')).toBe('INVALID_TOKEN')

    const user = await repo.findOne({ email })
    expect(user.passwordMeta.reset.attemptCount).toBe(1)
    expect(user.passwordMeta.reset.attemptsFrom).toBeInstanceOf(Date)
  })

  const ageWindow = (hours: number) =>
    repo.updateOne(
      { email },
      {
        $set: {
          'passwordMeta.reset.attemptsFrom': new Date(
            Date.now() - hours * 60 * 60 * 1000,
          ),
        },
      },
    )

  it('keeps the limit within 24 hours', async () => {
    await wrongGuesses(10)
    await ageWindow(23)

    expect(await guess(code)).toBe('TOO_MANY_ATTEMPTS')
  })

  it('restores attempts after 24 hours', async () => {
    await wrongGuesses(10)
    await ageWindow(25)

    expect(await guess(code)).toBe('OK')
  })

  it('limits parallel guesses on an expired window', async () => {
    await wrongGuesses(10)
    await ageWindow(25)

    const results = await wrongGuesses(50)

    // At most 10: guesses that all count before any reads are all rejected
    expect(
      results.filter((ref) => ref === 'INVALID_TOKEN').length,
    ).toBeLessThanOrEqual(10)
    const user = await repo.findOne({ email })
    expect(user.passwordMeta.reset.attemptCount).toBe(50)
    expect(await guess(code)).toBe('TOO_MANY_ATTEMPTS')
  })
})

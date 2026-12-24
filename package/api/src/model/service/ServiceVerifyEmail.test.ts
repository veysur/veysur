import { ServiceVerifyEmail } from './ServiceVerifyEmail'
import { asPrivate } from 'test-utils/asPrivate'

describe('ServiceVerifyEmail', () => {
  let service: ServiceVerifyEmail
  let mockRepoUser: { findOne: jest.Mock; updateOne: jest.Mock }
  let mockServiceEmail: { frequencyLimit: jest.Mock; send: jest.Mock }

  const config = {
    model: {
      app: {
        emailVerifyTokenTtlSeconds: 900,
        accountDomain: 'account.veysur.local',
        accountBasePath: '',
      },
    },
  }

  const user = {
    _id: 'user_1',
    email: 'jane@example.com',
    nameFirst: 'Jane',
    emailMeta: {
      verify: { status: { isVerified: false, isVerifiedAt: null }, token: [] },
      history: [],
    },
  }

  beforeEach(() => {
    jest.clearAllMocks()

    service = new ServiceVerifyEmail()

    mockRepoUser = {
      findOne: jest.fn(),
      updateOne: jest.fn().mockResolvedValue(undefined),
    }
    jest.spyOn(service, 'getRepo').mockImplementation(((name: string) => {
      const map: Record<string, unknown> = { user: mockRepoUser }
      return map[name] ?? {}
    }) as typeof service.getRepo)

    mockServiceEmail = {
      frequencyLimit: jest.fn().mockResolvedValue(undefined),
      send: jest.fn().mockResolvedValue(undefined),
    }
    jest.spyOn(service, 'getService').mockImplementation(((name: string) => {
      const map: Record<string, unknown> = { email: mockServiceEmail }
      return map[name] ?? {}
    }) as typeof service.getService)

    asPrivate<typeof service, { config: typeof config }>(service).config =
      config
  })

  describe('sendForUser', () => {
    test('builds a subdomain verify URL under the default (non-self-hosted) config', async () => {
      await service.sendForUser(user)

      expect(mockServiceEmail.send).toHaveBeenCalledWith(
        expect.objectContaining({
          templateData: expect.objectContaining({
            verifyUrl: expect.stringMatching(
              /^https:\/\/account\.veysur\.local\/verify-email\?/,
            ),
          }),
        }),
      )
    })

    test('builds a path-prefixed verify URL under a self-hosted (single-domain) config', async () => {
      asPrivate<typeof service, { config: typeof config }>(service).config = {
        model: {
          app: {
            ...config.model.app,
            accountDomain: 'veysur.local',
            accountBasePath: '/account',
          },
        },
      }

      await service.sendForUser(user)

      expect(mockServiceEmail.send).toHaveBeenCalledWith(
        expect.objectContaining({
          templateData: expect.objectContaining({
            verifyUrl: expect.stringMatching(
              /^https:\/\/veysur\.local\/account\/verify-email\?/,
            ),
          }),
        }),
      )
    })
  })

  describe('verify', () => {
    const userWithAttempts = (attemptCount: number) => ({
      ...user,
      emailMeta: {
        verify: {
          status: { isVerified: false, isVerifiedAt: null },
          attemptCount,
          token: [
            { token: '123456', expiresAt: new Date('2099-01-01T00:00:00Z') },
          ],
        },
        history: [],
      },
    })

    const verify = (token: string) =>
      service.verify({ email: user.email, token, aclContext: undefined })

    test('accepts a matching token on the 10th attempt', async () => {
      mockRepoUser.findOne.mockResolvedValue(userWithAttempts(10))

      await expect(verify('123456')).resolves.toBe(true)
    })

    test('wrong token is counted and throws INVALID_TOKEN', async () => {
      mockRepoUser.findOne.mockResolvedValue(userWithAttempts(1))

      await expect(verify('999999')).rejects.toMatchObject({
        ref: 'INVALID_TOKEN',
      })

      expect(mockRepoUser.updateOne).toHaveBeenCalledWith(
        { _id: 'user_1' },
        { $inc: { 'emailMeta.verify.attemptCount': 1 } },
      )
    })

    test('over the attempt limit throws MAX_ATTEMPTS before comparing', async () => {
      const readToken = jest.fn().mockReturnValue([])
      mockRepoUser.findOne.mockResolvedValue({
        ...user,
        emailMeta: {
          verify: {
            status: { isVerified: false },
            attemptCount: 11,
            get token() {
              return readToken()
            },
          },
        },
      })

      await expect(verify('123456')).rejects.toMatchObject({
        ref: 'MAX_ATTEMPTS',
      })

      expect(readToken).not.toHaveBeenCalled()
      expect(mockRepoUser.updateOne).not.toHaveBeenCalledWith(
        { _id: 'user_1' },
        expect.objectContaining({
          $set: expect.objectContaining({
            'emailMeta.verify.status.isVerified': true,
          }),
        }),
      )
    })
  })
})

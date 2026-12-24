import type { RepoUser } from '../repo/RepoUser'

const MAX_ATTEMPTS = 10
const WINDOW_MILLISECONDS = 24 * 60 * 60 * 1000

/** Where in the user record each kind of emailed code keeps its count */
export type EmailCodePath = 'passwordMeta.reset' | 'emailMeta.verify'

/**
 * Counts one guess at an emailed code against the account, and reports whether
 * it is still within the limit. Call before comparing the guess.
 *
 * The count is per account, so issuing a new code does not restore attempts.
 * The increment comes before the read, so parallel guesses cannot all see a
 * count under the limit.
 */
export async function countEmailCodeAttempt(
  repoUser: RepoUser,
  userId: string,
  path: EmailCodePath,
): Promise<boolean> {
  const countKey = `${path}.attemptCount`
  const fromKey = `${path}.attemptsFrom`
  const now = new Date()

  // Start a new window. The condition is in the filter, so of several parallel
  // requests only one can reset the count.
  await repoUser.updateOne(
    {
      _id: userId,
      $or: [
        { [fromKey]: { $exists: false } },
        { [fromKey]: { $lt: new Date(now.getTime() - WINDOW_MILLISECONDS) } },
      ],
    },
    { $set: { [countKey]: 0, [fromKey]: now } },
  )
  await repoUser.updateOne({ _id: userId }, { $inc: { [countKey]: 1 } })

  const user = await repoUser.findOne({ _id: userId })
  const [group, key] = path.split('.')
  return user?.[group]?.[key]?.attemptCount <= MAX_ATTEMPTS
}

import {
  Service,
  ServerErrorNotFound,
  ServerErrorForbidden,
  ServerErrorBadRequest,
} from '@datacapy/server'
import { DataSourceContext } from '@datacapy/om'
import momentTimezone from 'moment-timezone'
import {
  Survey,
  SurveyParticipant,
  buildTemplateContext,
  isEmbedOriginAllowed,
  resolveTemplate,
} from 'veysur-common'

import {
  ConfigJwt,
  Email,
  JwtParticipant,
  RepoEmailSuppression,
  RepoSettingProject,
  RepoSettingSurvey,
  RepoSurvey,
  RepoSurveyParticipant,
  RepoSurveyResponse,
  RepoPublishSnapshot,
  RepoSurveyPublication,
  ServiceProject,
} from 'model'
import { ERROR_BOT_CHECK_FAILED } from './botProtection/assertBotVerified'
import type { ServiceBotProtection } from './ServiceBotProtection'
import type { ServiceSurveyParticipantCache } from './core/ServiceSurveyParticipantCache'
import { findLiveSuppression } from 'model/common'
import { Jwt } from 'acl/util/Jwt'
import type { GeoServiceContract } from 'model/common'
import { ServiceEmailTemplate } from './core/ServiceEmailTemplate'
import { ServiceEmail } from './ServiceEmail'
import { ServiceEmailDomainCheck } from './ServiceEmailDomainCheck'
import { ParticipantToken } from './core/ServiceSurveyParticipant/ParticipantToken'
import { EmailVerifyToken } from './core/ServiceSurveyParticipant/EmailVerifyToken'
import { AclContext } from 'model/entity/AclContext'
import type { tagsEndpoint as e } from '@datacapy/server'

const ERROR_REG_REQUIRED = 'ERROR_REG_REQUIRED'
const ERROR_INVALID_TOKEN = 'ERROR_INVALID_TOKEN'
const ERROR_AUTH_FAIL = 'ERROR_AUTH_FAIL'
const ERROR_SURVEY_NOT_STARTED = 'ERROR_SURVEY_NOT_STARTED'
const ERROR_SURVEY_ENDED = 'ERROR_SURVEY_ENDED'
const ERROR_SNAPSHOT_NOT_FOUND = 'ERROR_SNAPSHOT_NOT_FOUND'
const ERROR_REG_NOT_OPEN = 'ERROR_REG_NOT_OPEN'
const ERROR_COUNTRY_BLOCKED = 'ERROR_COUNTRY_BLOCKED'
const ERROR_DISPOSABLE_EMAIL_DOMAIN = 'ERROR_DISPOSABLE_EMAIL_DOMAIN'
const ERROR_EMBED_NOT_ALLOWED = 'ERROR_EMBED_NOT_ALLOWED'

/** @endpoints authParticipant */
export class ServiceAuthParticipant extends Service {
  constructor() {
    super({
      name: 'authParticipant',
    })
  }

  /**
   * @route post /:surveyId
   * @acl public
   */
  async auth({
    surveyId,
    projectId,
    token,
    emailVerifyToken = undefined,
    embedOrigin = undefined,
    jwtConfig,
  }: {
    surveyId: string & e.Param
    projectId: string & e.Header<'X-Project-Id'>
    token?: string & e.Body
    emailVerifyToken?: string & e.Body
    embedOrigin?: string & e.Header<'X-Embed-Origin'>
    jwtConfig: ConfigJwt & e.Config<'model.app.jwt'>
  }) {
    const context = DataSourceContext.fromDataSources({
      project: { lookupKey: projectId },
    })
    const repoPublication =
      this.getRepo<RepoSurveyPublication>('surveyPublication')
    const repoPublishSnapshotData =
      this.getRepo<RepoPublishSnapshot>('publishSnapshot')

    const { publication, snapshot } = await this.getParticipantCache().getLive(
      projectId,
      surveyId,
      async () => {
        const publication = await repoPublication.findOne(
          {
            surveyId,
            stoppedAt: null,
          },
          { context },
        )

        if (!publication) {
          throw new ServerErrorNotFound({
            ref: ERROR_SURVEY_NOT_STARTED,
            key: 'error.surveyUnavailable',
            userMessage: 'Survey is not available',
          })
        }

        const snapshot = await repoPublishSnapshotData.findOne(
          {
            _id: publication.publishSnapshotId,
          },
          { context },
        )

        if (!snapshot) {
          throw new ServerErrorNotFound({
            ref: ERROR_SNAPSHOT_NOT_FOUND,
            key: 'error.publishSnapshotNotFound',
            userMessage: 'Survey snapshot not found',
          })
        }

        return { publication, snapshot }
      },
    )

    const survey = snapshot.surveyPartial

    // Reported by the embed iframe from its own ancestor origin; used only for
    // this check and never stored, so anonymous surveys stay untraceable.
    if (
      embedOrigin &&
      (!survey.access.embed ||
        !isEmbedOriginAllowed(embedOrigin, survey.access.embedDomains))
    ) {
      throw new ServerErrorForbidden({
        ref: ERROR_EMBED_NOT_ALLOWED,
        key: 'error.embedNotAllowed',
        userMessage: 'This survey cannot be embedded on this website',
      })
    }

    if (
      survey.schedule.start !== null &&
      momentTimezone(survey.schedule.start).isAfter()
    ) {
      throw new ServerErrorNotFound({
        ref: ERROR_SURVEY_NOT_STARTED,
        key: 'error.surveyNotStarted',
        userMessage: 'Survey has not started yet',
      })
    }
    if (
      survey.schedule.end !== null &&
      momentTimezone(survey.schedule.end).isBefore()
    ) {
      throw new ServerErrorNotFound({
        ref: ERROR_SURVEY_ENDED,
        key: 'error.surveyEnded',
        userMessage: 'Survey has ended',
      })
    }

    if (!token) {
      if (survey.access.publicReg) {
        // visitor must register to get a token (open or closed survey)
        throw new ServerErrorForbidden({
          ref: ERROR_REG_REQUIRED,
          key: 'error.registrationRequired',
          userMessage: 'Registration required',
        })
      }

      if (survey.access.open) {
        // fully open, no registration required — issue anonymous JWT
        const botProtection = await this.resolveBotProtection(
          survey,
          projectId,
          context,
        )
        const jwtParticipant = new JwtParticipant({
          participantId: null,
          surveyId,
          publishSnapshotId: snapshot._id,
          publicationId: publication._id,
          projectId,
          ...this.botClaims(botProtection, false),
        })
        return {
          ...(await this.createJsonWebToken(jwtParticipant, jwtConfig)),
          botProtection,
          botVerified: botProtection.provider === 'none',
        }
      }

      throw new ServerErrorForbidden({
        ref: ERROR_INVALID_TOKEN,
        key: 'error.invalidToken',
        userMessage: 'Invalid token',
      })
    }

    const repoSurveyParticipant =
      this.getRepo<RepoSurveyParticipant>('surveyParticipant')
    const participant = await repoSurveyParticipant.findOne(
      {
        surveyId,
        token,
      },
      { context },
    )

    if (!participant) {
      throw new ServerErrorForbidden({
        ref: ERROR_AUTH_FAIL,
        key: 'error.invalidCredentials',
        userMessage: 'Invalid credentials',
      })
    }

    if (
      participant.emailStatus === 'pending' &&
      emailVerifyToken &&
      participant.emailVerifyToken &&
      emailVerifyToken === participant.emailVerifyToken
    ) {
      await repoSurveyParticipant.updateOne(
        { _id: participant._id },
        { $set: { emailStatus: 'verified', updatedAt: new Date() } },
        { context },
      )
    }

    // A returning participant should continue against the publication/snapshot
    // they started answering against, not silently jump to whatever is
    // currently live — otherwise an in-progress response becomes unreachable
    // the moment the survey is republished with a new snapshot.
    let resumeSnapshotId = snapshot._id
    let resumePublicationId = publication._id
    let reset = false

    const repoSurveyResponse =
      this.getRepo<RepoSurveyResponse>('surveyResponse')
    const existingResponse = await repoSurveyResponse.findOne(
      { surveyId, participantId: participant._id, completed: false },
      { context, sort: { createdAt: -1 } },
    )

    // A response record is created as soon as the participant clicks "Start"
    // (before they've answered anything), so its mere existence doesn't mean
    // there's progress worth resuming — only pin them to the original
    // snapshot/publication once at least one answer has actually been saved.
    const hasPartialAnswers =
      !!existingResponse &&
      Object.keys(existingResponse.answers ?? {}).length > 0

    if (
      hasPartialAnswers &&
      existingResponse.publishSnapshotId !== snapshot._id
    ) {
      const originalSnapshot = await repoPublishSnapshotData.findOne(
        { _id: existingResponse.publishSnapshotId },
        { context },
      )

      if (originalSnapshot) {
        // Original snapshot still exists — resume against it, even though it
        // is no longer the live publication.
        resumeSnapshotId = existingResponse.publishSnapshotId
        resumePublicationId = existingResponse.publicationId
      } else {
        // Original snapshot was deleted mid-survey — there is nowhere to
        // resume the in-progress answers against, so start fresh on the
        // current live publication and tell the frontend why.
        reset = true
      }
    }

    // A participant who already saved answers has passed the check before
    const botProtection = await this.resolveBotProtection(
      survey,
      projectId,
      context,
    )
    const jwtParticipant = new JwtParticipant({
      ...this.botClaims(botProtection, hasPartialAnswers),
      // An anonymous survey must never link a response to a participant, so the
      // participant id is kept out of the JWT entirely — the auto-generated
      // sessionId is the only identifier that reaches the response layer.
      participantId: survey.access.anonymous ? null : participant._id,
      surveyId,
      publishSnapshotId: resumeSnapshotId,
      publicationId: resumePublicationId,
      projectId,
    })

    return {
      ...(await this.createJsonWebToken(jwtParticipant, jwtConfig)),
      reset,
      botProtection,
      botVerified: botProtection.provider === 'none' || hasPartialAnswers,
    }
  }

  /**
   * Upgrade the caller's participant JWT once the widget token checks out. The
   * old JWT already carries the survey, snapshot and session, so the new one
   * is the same identity with `botVerified` added. Anonymous surveys pass no
   * address to the provider.
   * @route post /:surveyId/bot-verify
   * @acl participant
   */
  async botVerify({
    surveyId,
    token,
    honeypot = undefined,
    ip = undefined,
    aclContext,
    jwtConfig,
  }: {
    surveyId: string & e.Param
    token: string & e.Body
    honeypot?: string & e.Body
    ip?: string & e.Request<'ip'>
    aclContext: AclContext & e.AclContext
    jwtConfig: ConfigJwt & e.Config<'model.app.jwt'>
  }) {
    if (aclContext.surveyId !== surveyId) {
      throw new ServerErrorForbidden({
        ref: ERROR_AUTH_FAIL,
        key: 'error.invalidCredentials',
        userMessage: 'Invalid credentials',
      })
    }
    const { projectId } = aclContext
    const context = DataSourceContext.fromDataSources({
      project: { lookupKey: projectId },
    })
    const survey = await this.loadSnapshotSurvey(
      aclContext.publishSnapshotId,
      context,
    )
    const botProtection = this.getBotProtectionService()
    const verified = await botProtection.verify({
      setting: await this.loadProjectBotProtection(projectId, context, true),
      surveyId,
      token,
      honeypot,
      remoteIp: survey?.access?.anonymous ? undefined : ip,
    })
    if (!verified) {
      throw new ServerErrorForbidden({
        ref: ERROR_BOT_CHECK_FAILED,
        key: 'error.botCheckFailed',
        userMessage: 'Please complete the security check to continue',
      })
    }

    const jwtParticipant = new JwtParticipant({
      participantId: aclContext.participantId,
      sessionId: aclContext.sessionId,
      surveyId,
      publishSnapshotId: aclContext.publishSnapshotId,
      publicationId: aclContext.publicationId,
      projectId,
      botRequired: true,
      botVerified: true,
    })
    return await this.createJsonWebToken(jwtParticipant, jwtConfig)
  }

  /**
   * A signed proof-of-work challenge for the `simple` provider.
   * @route post /:surveyId/bot-challenge
   * @acl participant
   */
  async botChallenge({
    surveyId,
    aclContext,
  }: {
    surveyId: string & e.Param
    aclContext: AclContext & e.AclContext
  }) {
    if (aclContext.surveyId !== surveyId) {
      throw new ServerErrorForbidden({
        ref: ERROR_AUTH_FAIL,
        key: 'error.invalidCredentials',
        userMessage: 'Invalid credentials',
      })
    }
    return this.getBotProtectionService().issueChallenge(surveyId)
  }

  private getParticipantCache(): ServiceSurveyParticipantCache {
    return this.getService<ServiceSurveyParticipantCache>(
      'surveyParticipantCache',
    )
  }

  private getBotProtectionService(): ServiceBotProtection {
    return this.getService<ServiceBotProtection>('botProtection')
  }

  private async loadSnapshotSurvey(
    publishSnapshotId: string,
    context: DataSourceContext,
  ): Promise<Survey | undefined> {
    const snapshot = await this.getRepo<RepoPublishSnapshot>(
      'publishSnapshot',
    ).findOne({ _id: publishSnapshotId }, { context })
    return snapshot?.surveyPartial
  }

  /** The check this survey applies, with nothing a participant must not see. */
  private async resolveBotProtection(
    survey: Survey,
    projectId: string,
    context: DataSourceContext,
  ) {
    return this.getBotProtectionService().resolve(
      await this.loadProjectBotProtection(projectId, context),
      survey.access.botProtection,
    )
  }

  /** Secret keys stay encrypted unless `decrypt` is set: only verification needs them, and that read is never cached. */
  private async loadProjectBotProtection(
    projectId: string,
    context: DataSourceContext,
    decrypt = false,
  ) {
    const load = async () => {
      const setting = await this.getRepo<RepoSettingProject>(
        'settingProject',
      ).findOne({}, { context, decrypt })
      return setting?.botProtection
    }
    return decrypt
      ? load()
      : this.getParticipantCache().getBotProtection(projectId, load)
  }

  private botClaims(
    botProtection: { provider: string },
    alreadyVerified: boolean,
  ) {
    return botProtection.provider === 'none'
      ? {}
      : { botRequired: true, botVerified: alreadyVerified }
  }

  /**
   * @route post /:surveyId/register
   * @acl public
   */
  async register({
    surveyId,
    projectId,
    nameFirst,
    nameLast,
    email,
    language,
    attributes,
    ip = undefined,
  }: {
    surveyId: string & e.Param
    projectId: string & e.Header<'X-Project-Id'>
    nameFirst: string & e.Body
    nameLast: string & e.Body
    email: string & e.Body
    language?: string & e.Body
    attributes?: Record<string, string> & e.Body
    ip?: string & e.Request<'ip'>
  }) {
    const geo = this.getService('geo') as unknown as
      GeoServiceContract | undefined
    if (geo) {
      const { country } = await geo.detectCountry({ ip })
      if (country && geo.isCountryBlocked(country)) {
        throw new ServerErrorForbidden({
          ref: ERROR_COUNTRY_BLOCKED,
          key: 'error.countryBlocked',
          userMessage:
            'VeySur does not currently provide service in your country',
        })
      }
    }

    if (
      await this.getService<ServiceEmailDomainCheck>(
        'emailDomainCheck',
      ).isDisposableEmailDomain(email)
    ) {
      throw new ServerErrorBadRequest({
        ref: ERROR_DISPOSABLE_EMAIL_DOMAIN,
        key: 'error.disposableEmailDomain',
        userMessage: 'Please use a permanent email address to register',
      })
    }

    const context = DataSourceContext.fromDataSources({
      project: { lookupKey: projectId },
    })

    const repoPublication =
      this.getRepo<RepoSurveyPublication>('surveyPublication')
    const repoPublishSnapshotData =
      this.getRepo<RepoPublishSnapshot>('publishSnapshot')

    const publication = await repoPublication.findOne(
      { surveyId, stoppedAt: null },
      { context },
    )
    if (!publication) {
      throw new ServerErrorNotFound({
        ref: ERROR_SURVEY_NOT_STARTED,
        key: 'error.surveyUnavailable',
        userMessage: 'Survey is not available',
      })
    }

    const snapshot = await repoPublishSnapshotData.findOne(
      { _id: publication.publishSnapshotId },
      { context },
    )
    if (!snapshot) {
      throw new ServerErrorNotFound({
        ref: ERROR_SNAPSHOT_NOT_FOUND,
        key: 'error.publishSnapshotNotFound',
        userMessage: 'Survey snapshot not found',
      })
    }

    const survey = snapshot.surveyPartial

    if (
      survey.schedule.start !== null &&
      momentTimezone(survey.schedule.start).isAfter()
    ) {
      throw new ServerErrorNotFound({
        ref: ERROR_SURVEY_NOT_STARTED,
        key: 'error.surveyNotStarted',
        userMessage: 'Survey has not started yet',
      })
    }
    if (
      survey.schedule.end !== null &&
      momentTimezone(survey.schedule.end).isBefore()
    ) {
      throw new ServerErrorNotFound({
        ref: ERROR_SURVEY_ENDED,
        key: 'error.surveyEnded',
        userMessage: 'Survey has ended',
      })
    }

    if (!survey.access.publicReg) {
      throw new ServerErrorForbidden({
        ref: ERROR_REG_NOT_OPEN,
        key: 'error.registrationNotOpen',
        userMessage: 'Registration is not open for this survey',
      })
    }

    const repoSurveyParticipant =
      this.getRepo<RepoSurveyParticipant>('surveyParticipant')
    const repoSurvey = this.getRepo<RepoSurvey>('survey')
    const repoSettingSurvey = this.getRepo<RepoSettingSurvey>('settingSurvey')

    const existingParticipant = await repoSurveyParticipant.findOne(
      { surveyId, email },
      { context },
    )

    if (existingParticipant) {
      await EmailVerifyToken.ensureFor(
        existingParticipant,
        repoSurveyParticipant,
        context,
      )

      if (!existingParticipant.reminderSentAt) {
        await this._sendRegistrationEmail({
          participant: existingParticipant,
          surveyId,
          projectId,
          survey,
          context,
          isReminder: true,
        })
      }
      return {
        message:
          'Registration successful. Check your email for the survey link.',
      }
    }

    const token = await ParticipantToken.generateUnique({
      surveyId,
      context,
      repoSurveyParticipant,
      repoSurvey,
      repoSettingSurvey,
    })

    const participant = new SurveyParticipant({
      surveyId,
      nameFirst,
      nameLast,
      email,
      language: language ?? 'en',
      token,
      emailVerifyToken: EmailVerifyToken.generate(),
      attributes: attributes ?? {},
      createdById: null,
    })

    await repoSurveyParticipant.create(participant, { context })

    await this._sendRegistrationEmail({
      participant,
      surveyId,
      projectId,
      survey,
      context,
    })

    return {
      message: 'Registration successful. Check your email for the survey link.',
    }
  }

  private async _sendRegistrationEmail({
    participant,
    surveyId,
    projectId,
    survey,
    context,
    isReminder = false,
  }: {
    participant: SurveyParticipant
    surveyId: string
    projectId: string
    survey: Survey
    context: DataSourceContext
    isReminder?: boolean
  }) {
    const repoEmailSuppression =
      this.getRepo<RepoEmailSuppression>('emailSuppression')
    const repoSurveyParticipant =
      this.getRepo<RepoSurveyParticipant>('surveyParticipant')
    const serviceEmail = this.getService<ServiceEmail>('email')
    const serviceEmailTemplate = this.getService(
      'emailTemplate',
    ) as ServiceEmailTemplate

    const project =
      await this.getService<ServiceProject>('project').getById(projectId)
    if (!project) {
      return
    }

    const suppressed = await findLiveSuppression(
      repoEmailSuppression,
      participant.email,
    )
    if (suppressed) {
      return
    }

    const emailTemplate = await serviceEmailTemplate.getResolved({
      projectId,
      surveyId,
      type: 'invite',
      lang: participant.language || 'en',
    })
    if (!emailTemplate) {
      return
    }

    const surveyDomain = this.config.model.app.webDomain
    const surveyLink = EmailVerifyToken.buildSurveyLink({
      surveyDomain,
      surveyId,
      token: participant.token,
      emailVerifyToken: participant.emailVerifyToken,
      language: participant.language,
    })

    const templateContext = buildTemplateContext({
      participant,
      survey: { name: survey.name, link: surveyLink },
      project: { name: project.name || this.config.model.app.companyName },
    })

    const subject = resolveTemplate(
      emailTemplate.subject || `You're invited: ${survey.name}`,
      templateContext,
    )
    const html = resolveTemplate(emailTemplate.body, templateContext)

    const bounceAddress = this.config.model.app.mail.bounceAddress
    const emailRecord: Email = {
      type: 'invite',
      projectId,
      to: participant.email,
      subject,
      html,
      templateData: { ...templateContext } as Record<string, unknown>,
      ...(bounceAddress && {
        envelopeFrom: `bounces+${projectId}-${surveyId}@${bounceAddress}`,
      }),
    }

    await serviceEmail.send(emailRecord)

    if (!emailRecord.error) {
      const sentField = isReminder ? 'reminderSentAt' : 'inviteSentAt'
      await repoSurveyParticipant.updateOne(
        { _id: participant._id },
        { $set: { [sentField]: new Date(), updatedAt: new Date() } },
        { context },
      )
    }
  }

  async createJsonWebToken(
    jwtParticipant: JwtParticipant,
    jwtConfig: ConfigJwt,
  ) {
    const expireSeconds: number =
      this.config.model.app.jwt.participantLifetimeSeconds
    const created = new Date()
    const jwt: string = await Jwt.create(
      { ...jwtParticipant },
      jwtConfig,
      expireSeconds,
    )

    return {
      jwt,
      created,
      expires: momentTimezone(created).add(expireSeconds, 'seconds'),
    }
  }
}

export default ServiceAuthParticipant

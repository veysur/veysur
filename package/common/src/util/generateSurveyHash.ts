import crypto from 'crypto'
import { Survey } from '../model/constructor/Survey'
import { SurveyLanguage } from '../model/constructor/SurveyLanguage'
import { SettingSurvey } from '../model/constructor/SettingSurvey'
import { SurveyElementCollection } from '../model/constructor/Survey/SurveyElementCollection'
import { isSurveyContent } from '../model/constructor/Survey/SurveyContent'
import { isSurveyQuestion } from '../model/constructor/Survey/SurveyQuestion'
import { SurveySectionCollection } from '../model/constructor/Survey/SurveySectionCollection'

export interface SurveyStateHashLanguage {
  languageCode?: string | null
  data?: unknown
}

export interface SurveyStateHashInput {
  survey: Survey | Record<string, unknown>
  languages?: SurveyStateHashLanguage[]
  participantAttribute?: { attributes?: unknown[] } | null
  participantAttributeLanguages?: SurveyStateHashLanguage[]
}

interface CanonicalSurveyState {
  survey: unknown
  languages: Array<{ languageCode: string; data: unknown }>
  participantAttribute: { attributes: unknown[] } | null
  participantAttributeLanguages: Array<{
    languageCode: string
    data: unknown
  }>
}

const VOLATILE_STATE_FIELDS = new Set(['createdAt', 'updatedAt', 'createdById'])

/**
 * Generate deterministic structural hash for a survey — excludes all L10n text.
 *
 * Hash is based on normalized survey content after publishPrep().
 * Language text is excluded: see generateSurveyLanguageHash for per-language hashes.
 *
 * @param survey - Survey to hash
 * @param settingSurvey - Project defaults for normalization
 * @returns SHA-256 hash (64 char hex string)
 */
export function generateSurveyStructuralHash(
  survey: Survey,
  settingSurvey: SettingSurvey,
): string {
  return hashCanonical(createPublishCanonicalSurvey(survey, settingSurvey))
}

/** @deprecated Use generateSurveyStructuralHash */
export const generateSurveyHash = generateSurveyStructuralHash

/**
 * Hash the complete stored draft state: the survey document, languages and
 * participant attribute records. Volatile timestamp and actor fields are
 * excluded; every other stored draft field (including `name`) is included.
 */
export function generateSurveyStateHash(input: SurveyStateHashInput): string {
  return hashCanonical(createCanonicalSurveyState(input, 'full'))
}

/**
 * Compute the publish content hash for a draft state using the same
 * canonicalisation and composition as publish snapshots.
 */
export function generateSurveyContentHash(
  input: SurveyStateHashInput,
  settingSurvey: SettingSurvey,
): string {
  const canonical = createCanonicalSurveyState(input, 'publish', settingSurvey)
  const structuralHash = hashCanonical(canonical.survey)
  const languageHashes = canonical.languages.map((language) =>
    hashCanonical(language.data),
  )
  const attributeHash = canonical.participantAttribute
    ? hashCanonical(canonical.participantAttribute.attributes)
    : undefined
  const attributeLanguageHashes = canonical.participantAttribute
    ? canonical.participantAttributeLanguages.map((language) =>
        hashCanonical(language.data),
      )
    : undefined
  return generateSnapshotContentHash(
    structuralHash,
    languageHashes,
    attributeHash,
    attributeLanguageHashes,
  )
}

/**
 * Generate deterministic hash for a single SurveyLanguage record.
 *
 * @param surveyLanguage - Language record to hash
 * @returns SHA-256 hash (64 char hex string)
 */
export function generateSurveyLanguageHash(surveyLanguage: {
  data?: SurveyLanguage['data']
}): string {
  return hashCanonical(surveyLanguage.data)
}

/**
 * Generate composite snapshot content hash from structural + language hashes.
 *
 * @param structuralHash - Hash of the survey structure (no L10n)
 * @param languageHashes - Hashes of each SurveyLanguage, sorted by languageCode by the caller
 * @returns SHA-256 hash (64 char hex string)
 */
export function generateSnapshotContentHash(
  structuralHash: string,
  languageHashes: string[],
  attributeStructureHash?: string,
  attributeLanguageHashes?: string[],
): string {
  const parts: string[] = [structuralHash, ...languageHashes]
  if (attributeStructureHash !== undefined) {
    parts.push(attributeStructureHash)
  }
  if (attributeLanguageHashes !== undefined) {
    parts.push(...attributeLanguageHashes)
  }
  const input = parts.join(':')
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex')
}

export function generateParticipantAttributeStructureHash(
  attributes: Array<{
    name: string
    required: boolean
    internal: boolean
    example: string | null
  }>,
): string {
  return hashCanonical(attributes)
}

export function generateParticipantAttributeLanguageHash(
  data: Record<string, { label?: string; description?: string }>,
): string {
  return hashCanonical(data)
}

function hashCanonical(value: unknown): string {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify(sortKeysDeep(value)), 'utf8')
    .digest('hex')
}

function createCanonicalSurveyState(
  input: SurveyStateHashInput,
  projection: 'full' | 'publish',
  settingSurvey?: SettingSurvey,
): CanonicalSurveyState {
  const languages = canonicalLanguageRecords(input.languages)
  const participantAttribute = input.participantAttribute
    ? { attributes: input.participantAttribute.attributes ?? [] }
    : null
  const participantAttributeLanguages = canonicalLanguageRecords(
    input.participantAttributeLanguages,
  )

  const survey =
    projection === 'full'
      ? stripVolatileStateFields(toPlainSurvey(input.survey))
      : createPublishCanonicalSurvey(
          input.survey instanceof Survey
            ? input.survey
            : new Survey(
                JSON.parse(JSON.stringify(input.survey)) as Record<
                  string,
                  unknown
                >,
              ),
          settingSurvey,
        )

  return {
    survey,
    languages,
    participantAttribute,
    participantAttributeLanguages,
  }
}

function canonicalLanguageRecords(
  records: SurveyStateHashLanguage[] | undefined,
): Array<{ languageCode: string; data: unknown }> {
  return [...(records ?? [])]
    .map((record) => ({
      languageCode: record.languageCode ?? '',
      data: record.data,
    }))
    .sort((a, b) => a.languageCode.localeCompare(b.languageCode))
}

function toPlainSurvey(survey: Survey | Record<string, unknown>): unknown {
  return JSON.parse(JSON.stringify(survey))
}

function stripVolatileStateFields(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripVolatileStateFields)
  if (!value || typeof value !== 'object') return value
  const result: Record<string, unknown> = {}
  for (const [key, entry] of Object.entries(value)) {
    if (VOLATILE_STATE_FIELDS.has(key)) continue
    result[key] = stripVolatileStateFields(entry)
  }
  return result
}

function createPublishCanonicalSurvey(
  survey: Survey,
  settingSurvey: SettingSurvey,
): unknown {
  const normalized = survey.publishPrep(settingSurvey)
  return createStructuralCanonicalRepresentation(normalized)
}

function createStructuralCanonicalRepresentation(survey: Survey): unknown {
  return {
    // Survey structure (no L10n text fields)
    // reads the raw element / section stores (all `kind`s) — content elements
    // and welcome/thank-you sections are first-class in the structural hash.
    elements: stripL10nFromElements(survey.elements),
    sections: stripL10nFromSections(survey.sections),
    elementIds: survey.elementIds,
    sectionIds: survey.sectionIds,

    // Settings (after publishPrep normalization)
    language: survey.language,
    presentation: survey.presentation,
    participant: survey.participant,
    data: survey.data,
    access: survey.access,
    notify: survey.notify,
    dataPolicy: stripL10nFromNestedText(survey.dataPolicy),
    legalNotice: stripL10nFromNestedText(survey.legalNotice),
    schedule: survey.schedule,
  }
}

function stripL10nFromElements(elements: SurveyElementCollection): unknown[] {
  if (!elements) return elements
  return Array.from(elements).map((element) => {
    // Content elements are first-class in the structural hash: adding, removing,
    // retyping, reconditioning, reconfiguring or reordering one forces a new
    // publication, exactly like a question. Their L10n text (body / caption) is
    // excluded here and rides the language hash instead.
    if (isSurveyContent(element)) {
      const config = element.config
      return {
        _id: element._id,
        kind: 'content',
        type: element.type,
        code: element.code,
        sectionId: element.sectionId,
        attributes: element.attributes,
        condition: element.condition,
        config: config?.youtube
          ? {
              youtube: {
                videoId: config.youtube.videoId ?? null,
                startAt: config.youtube.startAt ?? null,
              },
            }
          : null,
      }
    }
    if (!isSurveyQuestion(element)) {
      throw new Error(`Unexpected survey element kind: ${element.kind}`)
    }
    const q = element
    return {
      _id: q._id,
      type: q.type,
      code: q.code,
      sectionId: q.sectionId,
      attributes: q.attributes,
      condition: q.condition,
      subquestions: (q.subquestions ? Array.from(q.subquestions) : []).map(
        (sq) => ({
          _id: sq._id,
          type: sq.type,
          code: sq.code,
          attributes: sq.attributes,
        }),
      ),
      answerOptions: (q.answerOptions ? Array.from(q.answerOptions) : []).map(
        (ao) => ({
          _id: ao._id,
          code: ao.code,
        }),
      ),
    }
  })
}

function stripL10nFromSections(sections: SurveySectionCollection): unknown[] {
  if (!sections) return sections
  return Array.from(sections).map((g) => {
    const base: Record<string, unknown> = {
      _id: g._id,
      code: g.code,
      attributes: g.attributes,
      condition: g.condition,
    }
    // `kind` and `config.link` structure are emitted only when non-default, so
    // an existing group-only survey hashes byte-identically to before.
    const kind = g.kind
    if (kind && kind !== 'group') base.kind = kind
    const config = g.config
    if (config?.link) base.config = { link: { url: config.link.url ?? null } }
    return base
  })
}

function stripL10nFromNestedText(
  obj: Record<string, unknown>,
): Record<string, unknown> {
  if (!obj) return obj
  const { text: _text, ...rest } = obj
  return rest
}

function sortKeysDeep(obj: unknown): unknown {
  if (obj === null || obj === undefined) return obj
  if (Array.isArray(obj)) return obj.map(sortKeysDeep)
  if (typeof obj !== 'object') return obj
  return Object.keys(obj)
    .sort()
    .reduce(
      (sorted, key) => {
        sorted[key] = sortKeysDeep((obj as Record<string, unknown>)[key])
        return sorted
      },
      {} as Record<string, unknown>,
    )
}

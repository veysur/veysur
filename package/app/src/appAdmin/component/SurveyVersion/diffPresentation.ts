import type {
  CollectionDifference,
  FieldDifference,
  SurveyComparisonResult,
} from 'veysur-common'

export type DiffGroupKey =
  | 'settings'
  | 'sections'
  | 'questions'
  | 'subquestions'
  | 'answerOptions'
  | 'content'
  | 'participantAttributes'
  | 'translatedText'
  | 'reordering'

export interface DiffChange {
  id: string
  text: string
  oldValue?: string
  newValue?: string
}

export interface DiffGroup {
  key: DiffGroupKey
  label: string
  changes: DiffChange[]
  totalChanges: number
}

export interface DiffPresentation {
  groups: DiffGroup[]
  totalChanges: number
  summary: string
  isEquivalent: boolean
}

export interface DiffPresentationLookup {
  displayLanguage?: string
  questionTitles?: Record<string, string>
  sectionTitles?: Record<string, string>
  contentTitles?: Record<string, string>
  participantAttributeLabels?: Record<string, string>
}

const GROUP_LABELS: Record<DiffGroupKey, string> = {
  settings: 'Survey settings',
  sections: 'Sections',
  questions: 'Questions',
  subquestions: 'Subquestions',
  answerOptions: 'Answer options',
  content: 'Content',
  participantAttributes: 'Participant attributes',
  translatedText: 'Translated text',
  reordering: 'Ordering',
}

const ITEM_GROUP: Record<CollectionDifference['itemType'], DiffGroupKey> = {
  group: 'sections',
  section: 'sections',
  question: 'questions',
  subquestion: 'subquestions',
  answerOption: 'answerOptions',
  content: 'content',
}

const ITEM_LABEL: Record<CollectionDifference['itemType'], string> = {
  group: 'section',
  section: 'section',
  question: 'question',
  subquestion: 'subquestion',
  answerOption: 'answer option',
  content: 'content block',
}

const FIELD_LABELS: Record<string, string> = {
  name: 'name',
  desc: 'description',
  text: 'title',
  detail: 'detail',
  label: 'label',
  type: 'type',
  sectionId: 'section',
  condition: 'condition',
  required: 'required',
  internal: 'internal',
  example: 'example',
  contentHash: 'content hash',
  createdById: 'creator',
}

const SETTING_LABELS: Record<string, string> = {
  name: 'Survey name',
  createdById: 'Survey creator',
  language: 'Language settings',
  presentation: 'Presentation settings',
  participant: 'Participant settings',
  data: 'Data settings',
  access: 'Access settings',
  notify: 'Notification settings',
  schedule: 'Schedule settings',
  attributes: 'Survey attributes',
}

const l10nText = (
  value: unknown,
  displayLanguage?: string,
): string | undefined => {
  if (typeof value === 'string') return value
  if (!value || typeof value !== 'object') return undefined
  const record = value as Record<string, unknown>
  const candidates = [displayLanguage, 'en', ...Object.keys(record)].filter(
    (key): key is string => Boolean(key),
  )
  for (const key of candidates) {
    if (typeof record[key] === 'string' && record[key]) return record[key]
  }
  return undefined
}

const shortValue = (value: unknown): string | undefined => {
  if (value === null || value === undefined) return undefined
  if (typeof value === 'string') {
    const trimmed = value.length > 80 ? `${value.slice(0, 77)}...` : value
    return `"${trimmed}"`
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value)
  }
  if (Array.isArray(value)) {
    return value.length === 0
      ? 'empty list'
      : value
          .map((entry) => String(entry))
          .join(', ')
          .slice(0, 80)
  }
  return undefined
}

const quoteInline = (value: string | undefined): string =>
  value === undefined ? '' : ` ${value}`

const fieldLabel = (segment: string): string => {
  const cleaned = segment.replace(/\[[^\]]*\]/g, '')
  const [first, ...rest] = cleaned.split('.')
  const languageLike =
    rest.length === 1 && /^[a-z]{2}(-[a-z]+)?$/i.test(rest[0] ?? '')
  if (FIELD_LABELS[first]) return FIELD_LABELS[first]
  const remainder = languageLike ? [] : rest
  return [first, ...remainder].join(' / ')
}

interface ParsedCollectionPath {
  itemType: CollectionDifference['itemType']
  itemId: string
  field: string
  subItemType?: 'subquestion' | 'answerOption'
  subItemId?: string
  subField?: string
}

const parseCollectionPath = (path: string): ParsedCollectionPath | null => {
  const questionMatch =
    /^questions\[([^\]]+)\]\.subquestions\[([^\]]+)\]\.?(.*)$/.exec(path)
  if (questionMatch) {
    return {
      itemType: 'question',
      itemId: questionMatch[1],
      field: '',
      subItemType: 'subquestion',
      subItemId: questionMatch[2],
      subField: questionMatch[3],
    }
  }
  const optionMatch =
    /^questions\[([^\]]+)\]\.answerOptions\[([^\]]+)\]\.?(.*)$/.exec(path)
  if (optionMatch) {
    return {
      itemType: 'question',
      itemId: optionMatch[1],
      field: '',
      subItemType: 'answerOption',
      subItemId: optionMatch[2],
      subField: optionMatch[3],
    }
  }
  const match =
    /^(groups|sections|questions|contents)\[([^\]]+)\]\.?(.*)$/.exec(path)
  if (!match) return null
  const itemType: CollectionDifference['itemType'] =
    match[1] === 'groups'
      ? 'group'
      : match[1] === 'sections'
        ? 'section'
        : match[1] === 'questions'
          ? 'question'
          : 'content'
  return { itemType, itemId: match[2], field: match[3] }
}

const itemDisplayName = (
  itemType: CollectionDifference['itemType'],
  itemId: string,
  data: unknown,
  lookup: DiffPresentationLookup,
): string => {
  const record =
    data && typeof data === 'object'
      ? (data as Record<string, unknown>)
      : undefined
  const typeName = ITEM_LABEL[itemType]
  const provided =
    itemType === 'question'
      ? lookup.questionTitles?.[itemId]
      : itemType === 'group' || itemType === 'section'
        ? lookup.sectionTitles?.[itemId]
        : itemType === 'content'
          ? lookup.contentTitles?.[itemId]
          : undefined
  const text =
    provided ??
    l10nText(
      record?.text ?? record?.name ?? record?.label,
      lookup.displayLanguage,
    )
  const code =
    typeof record?.code === 'string' && record.code ? record.code : itemId
  const name = text || code
  return `${typeName} ${name}`
}

const diffFieldChangeText = (
  name: string,
  field: string,
  diff: FieldDifference,
): Pick<DiffChange, 'text' | 'oldValue' | 'newValue'> => {
  const label = fieldLabel(field)
  const oldValue = shortValue(diff.oldValue)
  const newValue = shortValue(diff.newValue)
  const action =
    diff.type === 'added'
      ? `${label} added`
      : diff.type === 'removed'
        ? `${label} removed`
        : `${label} changed`
  const inline =
    diff.type === 'modified'
      ? `${quoteInline(oldValue)} to${quoteInline(newValue)}`
      : diff.type === 'added'
        ? newValue
          ? `:${quoteInline(newValue)}`
          : ''
        : oldValue
          ? ` (was${quoteInline(oldValue)})`
          : ''
  return {
    text: `${name} ${action}${inline}`,
    oldValue,
    newValue,
  }
}

export function presentSurveyDiff(
  comparison: SurveyComparisonResult,
  lookup: DiffPresentationLookup = {},
): DiffPresentation {
  const groups = new Map<DiffGroupKey, DiffChange[]>()
  const push = (key: DiffGroupKey, change: DiffChange): void => {
    const list = groups.get(key) ?? []
    list.push(change)
    groups.set(key, list)
  }

  const changes = comparison.differences

  changes.fields.forEach((diff, index) => {
    const [root] = diff.path.split('.')
    const label = SETTING_LABELS[root] ?? fieldLabel(diff.path)
    const oldValue = shortValue(diff.oldValue)
    const newValue = shortValue(diff.newValue)
    const action =
      diff.type === 'added'
        ? 'added'
        : diff.type === 'removed'
          ? 'removed'
          : 'changed'
    const inline =
      diff.type === 'modified'
        ? `${quoteInline(oldValue)} to${quoteInline(newValue)}`
        : diff.type === 'added' && newValue
          ? `:${quoteInline(newValue)}`
          : diff.type === 'removed' && oldValue
            ? ` (was${quoteInline(oldValue)})`
            : ''
    const suffix = root === diff.path ? '' : ` (${diff.path})`
    push('settings', {
      id: `field-${index}-${diff.path}`,
      text: `${label}${suffix} ${action}${inline}`,
      oldValue,
      newValue,
    })
  })

  changes.l10n.forEach((diff, index) => {
    const label =
      diff.path === 'title'
        ? 'Title'
        : diff.path === 'dataPolicy.text'
          ? 'Data policy text'
          : diff.path === 'legalNotice.text'
            ? 'Legal notice text'
            : fieldLabel(diff.path)
    const oldValue = shortValue(diff.oldValue)
    const newValue = shortValue(diff.newValue)
    const action =
      diff.type === 'added'
        ? 'added'
        : diff.type === 'removed'
          ? 'removed'
          : 'changed'
    const inline =
      diff.type === 'modified'
        ? `${quoteInline(oldValue)} to${quoteInline(newValue)}`
        : diff.type === 'added' && newValue
          ? `:${quoteInline(newValue)}`
          : diff.type === 'removed' && oldValue
            ? ` (was${quoteInline(oldValue)})`
            : ''
    push('translatedText', {
      id: `l10n-${index}-${diff.path}-${diff.language}`,
      text: `${label} (${diff.language}) ${action}${inline}`,
      oldValue,
      newValue,
    })
  })

  changes.collections.forEach((collection, collectionIndex) => {
    const groupKey = ITEM_GROUP[collection.itemType]
    const baseName = itemDisplayName(
      collection.itemType,
      collection.itemId,
      collection.newData ?? collection.oldData,
      lookup,
    ).replace(/^[a-z]/, (letter) => letter.toUpperCase())
    if (collection.type === 'added' || collection.type === 'removed') {
      push(groupKey, {
        id: `collection-${collectionIndex}-${collection.path}`,
        text: `${collection.type === 'added' ? 'Added' : 'Removed'} ${ITEM_LABEL[collection.itemType]}: ${baseName}`,
      })
      return
    }

    for (const [index, diff] of (collection.differences ?? []).entries()) {
      const parsed = parseCollectionPath(diff.path)
      let targetGroup = groupKey
      let name = baseName
      let field = parsed?.field || diff.path
      if (parsed?.subItemType && parsed.subField !== undefined) {
        const parentRecord = collection.newData ?? collection.oldData
        const parent =
          parentRecord && typeof parentRecord === 'object'
            ? (parentRecord as Record<string, unknown>)
            : undefined
        const nestedList =
          parent?.[
            parsed.subItemType === 'subquestion'
              ? 'subquestions'
              : 'answerOptions'
          ]
        const nested = Array.isArray(nestedList)
          ? nestedList.find(
              (entry) =>
                entry &&
                typeof entry === 'object' &&
                (entry as Record<string, unknown>).code === parsed.subItemId,
            )
          : undefined
        targetGroup =
          parsed.subItemType === 'subquestion'
            ? 'subquestions'
            : 'answerOptions'
        name = itemDisplayName(
          parsed.subItemType === 'subquestion' ? 'subquestion' : 'answerOption',
          parsed.subItemId ?? '',
          nested,
          lookup,
        ).replace(/^[a-z]/, (letter) => letter.toUpperCase())
        field = parsed.subField
        if (!field && (diff.type === 'added' || diff.type === 'removed')) {
          push(targetGroup, {
            id: `collection-${collectionIndex}-${index}-${diff.path}`,
            text: `${diff.type === 'added' ? 'Added' : 'Removed'} ${parsed.subItemType === 'subquestion' ? 'subquestion' : 'answer option'}: ${name}`,
          })
          continue
        }
      }
      const change = diffFieldChangeText(name, field, diff)
      push(targetGroup, {
        id: `collection-${collectionIndex}-${index}-${diff.path}`,
        ...change,
      })
    }
  })

  changes.participantAttributes.forEach((diff, index) => {
    const label = lookup.participantAttributeLabels?.[diff.name] ?? diff.name
    if (diff.type === 'added' || diff.type === 'removed') {
      push('participantAttributes', {
        id: `attribute-${index}-${diff.name}`,
        text: `${diff.type === 'added' ? 'Added' : 'Removed'} participant attribute: ${label}`,
      })
      return
    }
    const fields = ['required', 'internal', 'example'] as const
    const changedFields = fields.filter(
      (field) => diff.oldData?.[field] !== diff.newData?.[field],
    )
    if (changedFields.length === 0) {
      push('participantAttributes', {
        id: `attribute-${index}-${diff.name}`,
        text: `Participant attribute ${label} changed`,
      })
      return
    }
    for (const field of changedFields) {
      const oldValue = shortValue(diff.oldData?.[field])
      const newValue = shortValue(diff.newData?.[field])
      push('participantAttributes', {
        id: `attribute-${index}-${diff.name}-${field}`,
        text: `Participant attribute ${label} ${field} changed${quoteInline(oldValue)} to${quoteInline(newValue)}`,
        oldValue,
        newValue,
      })
    }
  })

  changes.participantAttributesL10n.forEach((diff, index) => {
    const label = lookup.participantAttributeLabels?.[diff.name] ?? diff.name
    const oldValue = shortValue(diff.oldValue)
    const newValue = shortValue(diff.newValue)
    const action =
      diff.type === 'added'
        ? 'added'
        : diff.type === 'removed'
          ? 'removed'
          : 'changed'
    push('translatedText', {
      id: `attribute-l10n-${index}-${diff.name}-${diff.language}-${diff.field}`,
      text: `Participant attribute ${label} ${diff.field} (${diff.language}) ${action}${quoteInline(oldValue)} to${quoteInline(newValue)}`,
      oldValue,
      newValue,
    })
  })

  if (changes.reordering.groups) {
    push('reordering', {
      id: 'reorder-groups',
      text: 'Sections reordered',
    })
  }
  if (changes.reordering.questions) {
    push('reordering', {
      id: 'reorder-questions',
      text: 'Questions reordered',
    })
  }

  const groupOrder: DiffGroupKey[] = [
    'settings',
    'sections',
    'questions',
    'subquestions',
    'answerOptions',
    'content',
    'participantAttributes',
    'translatedText',
    'reordering',
  ]
  const outputGroups: DiffGroup[] = groupOrder
    .filter((key) => (groups.get(key)?.length ?? 0) > 0)
    .map((key) => {
      const groupChanges = groups.get(key) ?? []
      return {
        key,
        label: GROUP_LABELS[key],
        changes: groupChanges,
        totalChanges: groupChanges.length,
      }
    })

  const { addedItems, removedItems, modifiedItems, reorderedCollections } =
    comparison.summary
  const summary = comparison.isEquivalent
    ? 'No changes'
    : `${comparison.summary.totalChanges} change(s): ${addedItems} added, ${removedItems} removed, ${modifiedItems} modified${
        reorderedCollections ? `, ${reorderedCollections} reordered` : ''
      }`

  return {
    groups: outputGroups,
    totalChanges: comparison.summary.totalChanges,
    summary,
    isEquivalent: comparison.isEquivalent,
  }
}

import { attributesConfig } from '../attributesConfig'
import { SURVEY_ENTITY_TYPE_SUBQUESTION } from 'appAdmin/component/SurveyEditor'

type Operations = Parameters<
  NonNullable<(typeof attributesConfig)[number]['onChange']>
>[1]

// entityCode uses its own operation, not setSubquestionAttribute
const subquestionAttributeConfigs = attributesConfig.filter(
  (config) =>
    config.entityTypes.includes(SURVEY_ENTITY_TYPE_SUBQUESTION) &&
    config.id !== 'code',
)

describe('subquestion attribute configs', () => {
  it.each(subquestionAttributeConfigs.map((config) => [config.id, config]))(
    '%s writes a subquestion attribute',
    (attributeId, config) => {
      const operations = {
        setQuestionAttribute: jest.fn(),
        setSubquestionAttribute: jest.fn(),
      }
      config.onChange!(
        'value',
        operations as unknown as Operations,
        {
          entityType: SURVEY_ENTITY_TYPE_SUBQUESTION,
          id: 'sq1',
          parentId: 'q1',
        } as never,
      )
      expect(operations.setSubquestionAttribute).toHaveBeenCalledWith(
        'q1',
        'sq1',
        attributeId,
        'value',
      )
      expect(operations.setQuestionAttribute).not.toHaveBeenCalled()
    },
  )
})

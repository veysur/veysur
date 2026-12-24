// cspell:ignore aalert
import { Schema } from '@datacapy/schema'

import { surveyThankYouLinkUrlMeta } from '../model/constructor/Survey/attributeMeta/attributes/surveyThankYouLinkUrl'
import { hasHttpPrefixOrEmpty, isHttpUrl } from './urlRules'

describe('isHttpUrl', () => {
  test.each(['http://example.com', 'HTTPS://example.com/a?b=1'])(
    'accepts %s',
    (value) => expect(isHttpUrl(value)).toBe(true),
  )

  test.each([
    '',
    'javascript:alert(1)',
    'javascript://x%0aalert(1)',
    'data:text/html,x',
    'https://',
    ' https://example.com',
    'example.com',
  ])('refuses "%s"', (value) => expect(isHttpUrl(value)).toBe(false))
})

describe('the thank-you link save rule', () => {
  const validate = async (value: string) => {
    const schema = new Schema({
      url: surveyThankYouLinkUrlMeta.schemaSpec!,
    })
    return (await schema.validate({ url: value })).isValid
  }

  test.each(['', 'http://', 'https://exa', 'HTTPS://example.com'])(
    'allows "%s", in the rule and in the editor field',
    async (value) => {
      expect(hasHttpPrefixOrEmpty(value)).toBe(true)
      expect(await validate(value)).toBe(true)
    },
  )

  test.each(['javascript:alert(1)', 'data:text/html,x', 'https:/', 'h'])(
    'refuses "%s", in the rule and in the editor field',
    async (value) => {
      expect(hasHttpPrefixOrEmpty(value)).toBe(false)
      expect(await validate(value)).toBe(false)
    },
  )
})

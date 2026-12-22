import { genUniqueId } from '@datacapy/id'
import type { tagsSchema as t } from '@datacapy/schema'

import {
  BOT_PROTECTION_PROVIDER_NONE,
  ResolvedBotProtection,
} from '../service/BotProtectionConfig'
import { ResolvedMapConfig } from '../service/MapConfig'

export interface SettingProjectKeys {
  siteKey: string
  secretKey: string
}

/**
 * The stored document. The class below is hand-written because it normalises
 * nulls to defaults, so this is tagged with `construct` for the name only.
 *
 * @schema settingProject construct=SettingProject strict
 */
export interface SettingProjectDocument {
  _id: string & t.Required
  maps?: { googleApiKey?: string; provider?: string }
  botProtection?: {
    provider?: string
    cloudflare?: { siteKey?: string; secretKey?: string & t.Encrypt }
    google?: { siteKey?: string; secretKey?: string & t.Encrypt }
  }
  createdAt: Date & t.Default<'now'>
  updatedAt: Date & t.Default<'now'>
}

export interface SettingProjectData {
  _id: string
  maps?: {
    googleApiKey?: string | null
    provider?: string | null
  } | null
  botProtection?: {
    provider?: string | null
    cloudflare?: Partial<SettingProjectKeys> | null
    google?: Partial<SettingProjectKeys> | null
  } | null
  createdAt: Date
  updatedAt: Date
}

/** Provider keys as the admin sees them: the secret is blanked and `hasSecret` says whether one is stored. */
export type SettingProjectMaskedKeys = SettingProjectKeys & {
  hasSecret: boolean
}

/**
 * The project settings as the admin API returns them. Provider secret keys are
 * write-only, so each provider carries {@link SettingProjectMaskedKeys}.
 */
export type SettingProjectView = Pick<SettingProject, '_id'> & {
  maps?: Partial<SettingProject['maps']>
  botProtection?: {
    provider?: SettingProject['botProtection']['provider']
    cloudflare?: Partial<SettingProjectMaskedKeys>
    google?: Partial<SettingProjectMaskedKeys>
  }
}

/**
 * The project settings as a participant may see them: the effective map
 * provider and key, and the bot check with no secret key.
 */
export interface SettingProjectGated {
  maps: ResolvedMapConfig
  botProtection: ResolvedBotProtection
}

// Schema validation fills unset fields with null, so null/undefined become ''
function normaliseKeys(
  incoming: Partial<SettingProjectKeys> | null | undefined,
): SettingProjectKeys {
  return {
    siteKey: incoming?.siteKey ?? '',
    secretKey: incoming?.secretKey ?? '',
  }
}

/**
 * Project-wide settings that carry provider keys, kept out of `SettingSurvey`
 * because that document is read by the editor, the participant path and the
 * embed pointer. Maps and bot protection only.
 */
export class SettingProject {
  _id: string
  maps: { googleApiKey: string; provider?: string }
  botProtection: {
    provider: string
    cloudflare: SettingProjectKeys
    google: SettingProjectKeys
  }
  createdAt: Date
  updatedAt: Date

  constructor(data: Partial<SettingProjectData> = {}) {
    this._id = data._id || genUniqueId()
    this.maps = {
      googleApiKey: data.maps?.googleApiKey ?? '',
      ...(data.maps?.provider ? { provider: data.maps.provider } : {}),
    }
    this.botProtection = {
      provider: data.botProtection?.provider || BOT_PROTECTION_PROVIDER_NONE,
      cloudflare: normaliseKeys(data.botProtection?.cloudflare),
      google: normaliseKeys(data.botProtection?.google),
    }
    this.createdAt = (data.createdAt && new Date(data.createdAt)) || new Date()
    this.updatedAt = (data.updatedAt && new Date(data.updatedAt)) || new Date()
  }
}

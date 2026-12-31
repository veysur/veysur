// Generated from ServiceSurveyVersion.ts by datacapy-gen. Do not edit.
// cspell:disable
import type { ServerApiConfig } from '@datacapy/server'

export const surveyVersionConfig = {
  service: 'surveyVersion',
  enable: true,
  acl: { rules: [{ allow: false, role: 'all' }] },
  endpoints: {
    getAll: {
      method: 'getAll',
      verbs: ['get'],
      path: '/:surveyId',
      data: {
        surveyId: { src: 'param', required: true, type: String },
        projectId: {
          src: 'header',
          srcPath: 'X-Project-Id',
          required: true,
          type: String,
        },
        page: { src: 'query', required: false, type: Number, defaultValue: 1 },
        perPage: {
          src: 'query',
          required: false,
          type: Number,
          defaultValue: 20,
        },
        kind: { src: 'query', required: false, type: String },
        search: { src: 'query', required: false, type: String },
        actorId: { src: 'query', required: false, type: String },
        pinnedOnly: { src: 'query', required: false, type: Boolean },
      },
      acl: { rules: [{ allow: true, role: 'projectAdmin' }] },
    },
    get: {
      method: 'get',
      verbs: ['get'],
      path: '/:surveyId/:versionId',
      data: {
        surveyId: { src: 'param', required: true, type: String },
        versionId: { src: 'param', required: true, type: String },
        projectId: {
          src: 'header',
          srcPath: 'X-Project-Id',
          required: true,
          type: String,
        },
      },
      acl: { rules: [{ allow: true, role: 'projectAdmin' }] },
    },
    update: {
      method: 'update',
      verbs: ['patch'],
      path: '/:surveyId/:versionId',
      data: {
        surveyId: { src: 'param', required: true, type: String },
        versionId: { src: 'param', required: true, type: String },
        projectId: {
          src: 'header',
          srcPath: 'X-Project-Id',
          required: true,
          type: String,
        },
        label: { src: 'body', required: false, type: String },
        notes: { src: 'body', required: false, type: String },
        pinned: { src: 'body', required: false, type: Boolean },
      },
      acl: { rules: [{ allow: true, role: 'projectAdmin' }] },
    },
    compare: {
      method: 'compare',
      verbs: ['get'],
      path: '/:surveyId/compare/:versionIdA/:versionIdB',
      data: {
        surveyId: { src: 'param', required: true, type: String },
        versionIdA: { src: 'param', required: true, type: String },
        versionIdB: { src: 'param', required: true, type: String },
        projectId: {
          src: 'header',
          srcPath: 'X-Project-Id',
          required: true,
          type: String,
        },
      },
      acl: { rules: [{ allow: true, role: 'projectAdmin' }] },
    },
    compareWithCurrent: {
      method: 'compareWithCurrent',
      verbs: ['get'],
      path: '/:surveyId/compare-with-current/:versionId',
      data: {
        surveyId: { src: 'param', required: true, type: String },
        versionId: { src: 'param', required: true, type: String },
        projectId: {
          src: 'header',
          srcPath: 'X-Project-Id',
          required: true,
          type: String,
        },
      },
      acl: { rules: [{ allow: true, role: 'projectAdmin' }] },
    },
    delete: {
      method: 'delete',
      verbs: ['delete'],
      path: '/:surveyId/:versionId',
      data: {
        surveyId: { src: 'param', required: true, type: String },
        versionId: { src: 'param', required: true, type: String },
        projectId: {
          src: 'header',
          srcPath: 'X-Project-Id',
          required: true,
          type: String,
        },
      },
      acl: { rules: [{ allow: true, role: 'projectAdmin' }] },
    },
    restore: {
      method: 'restore',
      verbs: ['post'],
      path: '/:surveyId/:versionId/restore',
      data: {
        surveyId: { src: 'param', required: true, type: String },
        versionId: { src: 'param', required: true, type: String },
        projectId: {
          src: 'header',
          srcPath: 'X-Project-Id',
          required: true,
          type: String,
        },
      },
      acl: { rules: [{ allow: true, role: 'projectAdmin' }] },
    },
  },
} satisfies ServerApiConfig

export default surveyVersionConfig

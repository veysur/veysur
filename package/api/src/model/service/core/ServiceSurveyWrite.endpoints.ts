// Generated from ServiceSurveyWrite.ts by datacapy-gen. Do not edit.
// cspell:disable
import type { ServerApiConfig } from '@datacapy/server'

export const surveyWriteConfig = {
  service: 'surveyWrite',
  enable: true,
  acl: { rules: [{ allow: false, role: 'all' }] },
  endpoints: {
    propose: {
      method: 'propose',
      verbs: ['post'],
      path: '/:surveyId/propose',
      data: {
        surveyId: { src: 'param', required: true, type: String },
        projectId: {
          src: 'header',
          srcPath: 'X-Project-Id',
          required: true,
          type: String,
        },
        baseVersionId: { src: 'body', required: false, type: String },
        idempotencyKey: { src: 'body', required: true, type: String },
        operations: { src: 'body', required: true, type: Array },
        capabilities: { src: 'body', required: false, type: Array },
        autoApply: { src: 'body', required: false, type: Boolean },
        confirmed: { src: 'body', required: false, type: Boolean },
        provenance: { src: 'body', required: false },
      },
      acl: { rules: [{ allow: true, role: 'projectAdmin' }] },
    },
    accept: {
      method: 'accept',
      verbs: ['post'],
      path: '/:surveyId/accept/:requestId',
      data: {
        surveyId: { src: 'param', required: true, type: String },
        requestId: { src: 'param', required: true, type: String },
        projectId: {
          src: 'header',
          srcPath: 'X-Project-Id',
          required: true,
          type: String,
        },
        confirmed: { src: 'body', required: false, type: Boolean },
        confirm: { src: 'body', required: false, type: Boolean },
      },
      acl: { rules: [{ allow: true, role: 'projectAdmin' }] },
    },
    undoLastAutomatedWrite: {
      method: 'undoLastAutomatedWrite',
      verbs: ['post'],
      path: '/:surveyId/undo-last-automated',
      data: {
        surveyId: { src: 'param', required: true, type: String },
        projectId: {
          src: 'header',
          srcPath: 'X-Project-Id',
          required: true,
          type: String,
        },
      },
      acl: { rules: [{ allow: true, role: 'projectAdmin' }] },
    },
    get: {
      method: 'get',
      verbs: ['get'],
      path: '/:surveyId/request/:requestId',
      data: {
        surveyId: { src: 'param', required: true, type: String },
        requestId: { src: 'param', required: true, type: String },
        projectId: {
          src: 'header',
          srcPath: 'X-Project-Id',
          required: true,
          type: String,
        },
      },
      acl: { rules: [{ allow: true, role: 'projectAdmin' }] },
    },
    getAll: {
      method: 'getAll',
      verbs: ['get'],
      path: '/:surveyId/list',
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
      },
      acl: { rules: [{ allow: true, role: 'projectAdmin' }] },
    },
  },
} satisfies ServerApiConfig

export default surveyWriteConfig

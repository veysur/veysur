import { fixupConfigRules } from '@eslint/compat'
import js from '@eslint/js'
import { plugin as shadcn } from '@shadcn/lint'
import reactHooks from 'eslint-plugin-react-hooks'
import reactJsx from 'eslint-plugin-react/configs/jsx-runtime.js'
import react from 'eslint-plugin-react/configs/recommended.js'
import globals from 'globals'
import ts from 'typescript-eslint'

// Import boundaries between the sub-apps, shared code, and the extension
// package veysur-app-cloud, whose code never lives in this repo.
const cloudPackageGroup = {
  group: [
    'veysur-app-cloud',
    'veysur-app-cloud/**',
    'veysur-common-cloud',
    'veysur-common-cloud/**',
  ],
  message:
    'This code must not import veysur-app-cloud or veysur-common-cloud ' +
    '(extension code, not part of this repo).',
}

const serverOnlyGroup = {
  group: ['veysur-common/server', 'veysur-common/server/**'],
  message:
    'veysur-common/server holds server-only models; the browser bundle ' +
    'must not import it.',
}

const noSubAppGroup = {
  group: [
    '**/appAdmin',
    '**/appAdmin/**',
    '**/appSurvey',
    '**/appSurvey/**',
    '**/appAccount',
    '**/appAccount/**',
  ],
  message:
    'Shared code (src/component, src/hook, src/common, src/registry) must not ' +
    'import a sub-app tree (appAdmin/appSurvey/appAccount). Move the shared ' +
    'symbol down into src/.',
}

// Shared code (src/component, src/hook, src/common, src/registry): no sub-app
// imports and no extension code.
const sharedImportRule = [
  'error',
  { patterns: [noSubAppGroup, cloudPackageGroup, serverOnlyGroup] },
]

// appAdmin / appSurvey ship in the self-hosted build — they may not import
// extension code (veysur-app-cloud, veysur-common-cloud).
const selfHostedAppImportRule = [
  'error',
  { patterns: [cloudPackageGroup, serverOnlyGroup] },
]

export default [
  {
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
  },
  js.configs.recommended,
  ...ts.configs.recommended,
  ...fixupConfigRules([
    {
      ...react,
      settings: {
        react: { version: 'detect' },
      },
    },
    reactJsx,
  ]),
  {
    plugins: {
      'react-hooks': reactHooks,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
    },
  },
  {
    rules: {
      // TypeScript's own type checking already validates prop shapes via
      // interfaces/types; this rule doesn't understand TS and produces
      // false positives on every strictly-typed component.
      'react/prop-types': 'off',
    },
  },
  {
    files: [
      'src/component/**',
      'src/hook/**',
      'src/common/**',
      'src/registry/**',
    ],
    rules: {
      'no-restricted-imports': sharedImportRule,
    },
  },
  {
    files: ['src/appAdmin/**', 'src/appSurvey/**'],
    rules: {
      'no-restricted-imports': selfHostedAppImportRule,
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: {
      shadcn,
    },
    settings: {
      shadcn: {
        note: 'See package/theme/TOKENS.md for the design tokens and usage rules.',
      },
    },
    rules: {
      'shadcn/no-raw-colors': [
        'error',
        {
          // Decorative blue stat values in MergeStatistics; see TOKENS.md's
          // "known deviations" appendix.
          allow: ['text-blue-600'],
        },
      ],
      'shadcn/no-arbitrary-values': [
        'error',
        {
          allow: [
            // Full-viewport heights and safe-area insets.
            'min-h-[calc(100vh-4rem)]',
            'min-h-[60vh]',
            'h-[60vh]',
            'h-[calc(100vh-120px)]',
            'max-h-[calc(100vh-120px)]',
            'max-h-[90vh]',
            'max-h-[75vh]',
            'h-[calc(3.25rem+env(safe-area-inset-bottom))]',
            'pb-[env(safe-area-inset-bottom)]',
            'max-h-[min(20rem,60dvh)]',
            'w-[min(24rem,calc(100vw-2rem))]',
            // Three-column header/footer grid with an auto centre column.
            'grid-cols-[1fr_auto_1fr]',
            // Input-style focus ring and transition shared with the shadcn
            // primitives.
            'transition-[color,box-shadow]',
            'focus-within:ring-[3px]',
            // Touch-target pseudo-element in MoveNav.
            "[@media(hover:none)]:after:content-['']",
          ],
        },
      ],
      'shadcn/no-unknown-classes': [
        'error',
        {
          allow: [
            // Styled by appAdmin's own stylesheet (appAdmin/index.css).
            'tiptap-editor-content',
            'tiptap-editor-wrapper',
            'tiptap-bubble-menu',
            // Hooks used by the e2e and unit tests.
            'action-menu',
            'delete',
            'language-toggle',
            'survey-container',
            'survey-name-input',
            'survey-submit-btn',
            'survey-thank-you',
            'survey-thank-you-message',
            'survey-welcome',
            'survey-welcome-container',
            'survey-welcome-continue-btn',
            // Test-only forwarded class fixture.
            'custom-class',
            // Sonner group marker for group-[.toaster] variants.
            'toaster',
          ],
        },
      ],
      'shadcn/require-static-classes': 'error',
      'shadcn/no-restyle': [
        'error',
        {
          allow: ['layout'],
          contracts: [
            // Badges adjust size/shape/typography; colour goes through variants.
            {
              pattern: '^Badge$',
              allow: ['layout', 'spacing', 'typography', 'shape', 'effects'],
            },
            // Labels accept compact/muted/form-adjacent treatments.
            {
              pattern: '^Label$',
              allow: ['layout', 'spacing', 'typography', 'color', 'effects'],
            },
            // Cards accept panel surface and spacing adjustments.
            {
              pattern: '^Card$',
              allow: [
                'layout',
                'spacing',
                'color',
                'shape',
                'effects',
                'motion',
              ],
            },
            {
              pattern: '^CardHeader$',
              allow: ['layout', 'spacing', 'color'],
            },
            {
              pattern: '^CardTitle$',
              allow: ['layout', 'spacing', 'typography', 'color'],
            },
            {
              pattern: '^CardDescription$',
              allow: ['layout', 'typography'],
            },
            {
              pattern: '^CardContent$',
              allow: ['layout', 'spacing', 'typography'],
            },
            {
              pattern: '^CardFooter$',
              allow: ['layout', 'spacing', 'shape'],
            },
            // Structure rows own their editor-row styling.
            {
              pattern: '^ListGroupItem$',
              allow: [
                'layout',
                'spacing',
                'color',
                'typography',
                'shape',
                'motion',
                'survey-welcome',
              ],
            },
            // Visibility/reveal utilities on editor and menu triggers are
            // state plumbing, not appearance, and are also used by ActionMenu.
            {
              pattern: '^Button$',
              allow: [
                'layout',
                'transition-opacity',
                'opacity-*',
                'hover:opacity-100',
                'focus-visible:opacity-100',
                'data-[state=open]:opacity-100',
                'group-hover:opacity-100',
                'group-focus-within:opacity-100',
                'group-hover/add:opacity-100',
                'group-focus-within/add:opacity-100',
                '[@media(hover:none)]:opacity-100',
                '[@media(hover:none)]:opacity-40',
                // Test-selector hooks used by e2e/unit tests; not styling.
                'action-menu',
                'language-toggle',
                'survey-submit-btn',
                'survey-welcome-continue-btn',
                // Reviewed one-off exceptions: segmented buttons, compact inline
                // actions, elevated survey submit and the indented structure
                // "Add element" row.
                'rounded-l-none',
                'rounded-r-none',
                'rounded-full',
                'text-xs',
                'text-muted-foreground',
                'pl-6',
                'shadow-lg',
              ],
            },
            // ActionMenu owns its menu trigger; callers control visibility.
            {
              pattern: '^ActionMenu$',
              allow: ['layout', 'motion', 'effects'],
            },
            // Menus and overlays accept colour/typography/spacing overrides.
            {
              pattern: '^Dropdown(MenuItem|MenuLabel)$',
              allow: ['layout', 'spacing', 'color', 'typography'],
            },
            {
              pattern: '^PopoverContent$',
              allow: ['layout', 'spacing', 'color'],
            },
            {
              pattern: '^Collapsible(Content|Trigger)?$',
              allow: ['layout', 'spacing', 'typography', 'color'],
            },
            {
              pattern: '^Dialog(Body|Content|Footer|Header)$',
              allow: ['layout', 'spacing'],
            },
            {
              pattern: '^Dialog(Title|Description)$',
              allow: ['layout', 'spacing', 'typography'],
            },
            { pattern: '^Alert$', allow: ['layout', 'spacing'] },
            {
              pattern: '^AlertDescription$',
              allow: ['layout', 'spacing', 'typography'],
            },
            { pattern: '^RadioGroup$', allow: ['layout', 'spacing'] },
            { pattern: '^Container$', allow: ['layout', 'spacing'] },
            {
              pattern: '^AvatarFallback$',
              allow: ['layout', 'typography', 'color'],
            },
            {
              pattern: '^Sidebar(Inset|GroupLabel|MenuButton)$',
              allow: ['layout', 'spacing'],
            },
            {
              pattern: '^Tabs(Trigger|Content)$',
              allow: ['layout', 'spacing'],
            },
            {
              pattern: '^Pagination(Link|Previous|Next)$',
              allow: ['layout', 'effects'],
            },
            { pattern: '^Accordion$', allow: ['layout', 'spacing'] },
            {
              pattern: '^Table(Row|Cell|Head)$',
              allow: ['layout', 'spacing', 'color', 'typography'],
            },
            { pattern: '^AdminPageLayout$', allow: ['layout', 'spacing'] },
            // Inputs accept spacing, sizing and native-picker background overrides.
            {
              pattern: '^Input$',
              allow: ['layout', 'spacing', 'typography', 'color'],
            },
            { pattern: '^Textarea$', allow: ['layout', 'typography'] },
          ],
        },
      ],
      // Dynamic values (editor sizing, transforms, aspect ratio) are audited
      // separately before this rule is turned on.
      'shadcn/no-inline-styles': 'off',
    },
  },
  {
    files: ['src/component/shadcn/**'],
    rules: {
      'shadcn/no-restyle': 'off',
      'shadcn/no-arbitrary-values': 'off',
      'shadcn/require-static-classes': 'off',
    },
  },
  {
    // The public appAccount shell must not import veysur-app-cloud (its
    // extra route modules and sub-app) so the
    // self-hosted account build tree-shakes them. Router.tsx reaches it
    // through a PUBLIC_EDITION-gated require() (a runtime dep the
    // no-restricted-imports rule does not inspect).
    files: ['src/appAccount/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [cloudPackageGroup, serverOnlyGroup] },
      ],
    },
  },
  {
    ignores: ['dist/'],
  },
]

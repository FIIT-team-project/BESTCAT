import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTypeScript from 'eslint-config-next/typescript'
import sonarjs from 'eslint-plugin-sonarjs'

const featuresPath = './src/features'
const featureNames = readdirSync(new URL(`${featuresPath}/`, import.meta.url), {
  withFileTypes: true,
})
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)

const eslintConfig = [
  ...nextVitals,
  ...nextTypeScript,
  {
    files: ['src/{features,shared}/**/*.{js,jsx,mjs,ts,tsx,mts,cts}'],
    rules: {
      'import/no-restricted-paths': [
        'error',
        {
          basePath: import.meta.dirname,
          zones: [
            {
              target: [featuresPath, './src/shared'],
              from: './src/app',
              message: 'App modules can only be imported within app.',
            },
            {
              target: './src/shared',
              from: featuresPath,
              message: 'Shared code cannot import features.',
            },
            ...featureNames.map((name) => ({
              target: join(featuresPath, name),
              from: featuresPath,
              except: [name],
              message: 'Move code used by multiple features into shared.',
            })),
          ],
        },
      ],
    },
  },
  {
    rules: {
      '@typescript-eslint/ban-ts-comment': 'warn',
      '@typescript-eslint/no-empty-object-type': 'warn',
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        {
          vars: 'all',
          args: 'after-used',
          ignoreRestSiblings: false,
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          destructuredArrayIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^(_|ignore)',
        },
      ],
    },
  },
  {
    ignores: [
      '.next/',
      'src/payload-types.ts',
      'src/payload-generated-schema.ts',
      '.agents/',
      '.docs/',
    ],
  },
  sonarjs.configs.recommended,
]

export default eslintConfig

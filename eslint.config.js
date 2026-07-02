import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import prettier from 'eslint-config-prettier'

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'coverage'] },

  // Base JS recommended rules for every file (incl. this config).
  js.configs.recommended,

  // Type-aware linting for the buildable source (the files tsconfig.json covers).
  // `strictTypeChecked` needs type info, so we point it at the project via
  // projectService; `no-deprecated` (not in the preset) catches deprecated APIs.
  {
    files: ['src/**/*.ts'],
    ignores: ['src/__tests__/**'],
    extends: [tseslint.configs.strictTypeChecked],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-deprecated': 'error',
      // Numbers stringify safely; allow them in template literals.
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
    },
  },

  // Tests are excluded from tsconfig.json, so lint them without type info.
  {
    files: ['src/__tests__/**/*.ts'],
    extends: [tseslint.configs.strict],
  },

  // Must be last: turns off rules that would conflict with Prettier formatting.
  prettier,
)

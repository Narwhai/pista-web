const tseslint = require('typescript-eslint');
const angular = require('angular-eslint');
const prettierConfig = require('eslint-config-prettier');

module.exports = tseslint.config(
  {
    ignores: ['dist/**', 'node_modules/**', 'coverage/**', '**/*.min.*', '**/generated/**'],
  },
  {
    files: ['**/*.ts'],
    extends: [...tseslint.configs.recommended, ...angular.configs.tsRecommended],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.json', './tsconfig.app.json', './tsconfig.spec.json'],
        tsconfigRootDir: __dirname,
        sourceType: 'module',
      },
    },
    processor: angular.processInlineTemplates,
    rules: {
      // Angular 22's migration adds Eager to preserve pre-v22 change-detection behavior.
      '@angular-eslint/prefer-on-push-component-change-detection': 'off',
      ...prettierConfig.rules,
    },
  },
  {
    files: ['**/*.html'],
    extends: [...angular.configs.templateRecommended],
    rules: {
      ...prettierConfig.rules,
    },
  },
);

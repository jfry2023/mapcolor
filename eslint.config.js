import js from '@eslint/js';
import boundaries from 'eslint-plugin-boundaries';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['dist/**', 'coverage/**', 'node_modules/**', 'supabase/functions/**/index.ts'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      globals: {
        ...globals.browser,
        ...globals.node,
        ...globals.worker,
      },
    },
    plugins: {
      boundaries,
      'react-hooks': reactHooks,
    },
    settings: {
      'import/resolver': {
        node: {
          extensions: ['.js', '.jsx', '.ts', '.tsx'],
        },
      },
      'boundaries/include': ['src/**/*'],
      'boundaries/elements': [
        { type: 'dominio', pattern: 'src/dominio/**/*', mode: 'full' },
        { type: 'motor', pattern: 'src/motor/**/*', mode: 'full' },
        { type: 'supabase', pattern: 'src/supabase/**/*', mode: 'full' },
        { type: 'offline', pattern: 'src/offline/**/*', mode: 'full' },
        { type: 'documentos', pattern: 'src/documentos/**/*', mode: 'full' },
        { type: 'ui', pattern: 'src/ui/**/*', mode: 'full' },
      ],
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      'boundaries/element-types': [
        'error',
        {
          default: 'disallow',
          rules: [
            { from: 'dominio', allow: ['dominio'] },
            { from: 'motor', allow: ['dominio', 'motor'] },
            { from: 'supabase', allow: ['dominio', 'supabase'] },
            { from: 'offline', allow: ['dominio', 'supabase', 'offline'] },
            { from: 'documentos', allow: ['dominio', 'motor', 'documentos'] },
            {
              from: 'ui',
              allow: ['dominio', 'motor', 'supabase', 'offline', 'documentos', 'ui'],
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/dominio/**/*.{ts,tsx}', 'src/motor/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['react', 'react/*', 'react-dom', 'react-dom/*', 'dexie', 'dexie/*', '@supabase/*', 'exceljs', 'jspdf', 'jspdf-*'],
              message:
                'Las capas puras (dominio y motor) no pueden importar React, Dexie, Supabase, ExcelJS ni jsPDF.',
            },
          ],
        },
      ],
    },
  },
);

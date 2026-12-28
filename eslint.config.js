const js = require('@eslint/js');
const globals = require('globals');

module.exports = [
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 2021,
      sourceType: 'commonjs',
      globals: {
        ...globals.browser,
        ...globals.commonjs,
        ...globals.es6,
        ...globals.node,
        ...globals.jquery,
        ...globals.jest,
        app: 'readonly',
        isDev: 'readonly',
        Sentry: 'readonly',
        loadScript: 'readonly',
        verseListTemplate: 'readonly',
        ipcNsi: 'readonly',
        ipcSettings: 'readonly',
        ipcDb: 'readonly',
        ipcGeneral: 'readonly',
        app_controller: 'readonly',
        theme_controller: 'readonly',
        uiHelper: 'readonly',
        i18n: 'readonly',
        platformHelper: 'readonly',
        device: 'readonly',
        cordova: 'readonly',
      },
    },
    rules: {
      indent: [
        'warn',
        2,
        {
          SwitchCase: 1,
          FunctionDeclaration: { parameters: 'first' },
          FunctionExpression: { parameters: 'first' },
          CallExpression: { arguments: 'first' },
          ArrayExpression: 'first',
          ObjectExpression: 'first',
          ignoreComments: true,
        },
      ],
      semi: ['warn', 'always'],
      'no-unused-vars': 'warn',
      'no-redeclare': 'warn',
      'block-scoped-var': 'warn',
    },
  },
  {
    files: ['build_scripts/frontend/**/*.js'],
    languageOptions: {
      ecmaVersion: 2021,
      sourceType: 'module',
      globals: {
        ...globals.node,
        ...globals.es2021,
      },
    },
  },
];

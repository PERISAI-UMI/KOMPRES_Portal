import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

// Pola yang melanggar design_system.anti_slop di docs/perisai-kompres-web-spec.json
const HEX = '#[0-9a-fA-F]{3,8}\\b';
const COLOR_FN = '\\b(rgb|rgba|hsl|hsla|oklch)\\(';
const ARBITRARY_COLOR =
  '\\b(bg|text|border|ring|fill|stroke|from|to|via|outline|decoration|shadow)-\\[';

const bannedStyleSelectors = [
  {
    selector: `JSXAttribute[name.name='className'] Literal[value=/${HEX}/]`,
    message: 'Dilarang memakai hex di className. Pakai token dari tokens.css.',
  },
  {
    selector: `JSXAttribute[name.name='className'] Literal[value=/${ARBITRARY_COLOR}/]`,
    message:
      'Dilarang memakai nilai warna arbitrer Tailwind. Pakai token (bg-surface-1, text-muted, dll.).',
  },
  {
    selector: `JSXAttribute[name.name='style'] Literal[value=/${HEX}/]`,
    message: 'Dilarang memakai hex di style. Pakai variabel CSS dari tokens.css.',
  },
  {
    selector: `JSXAttribute[name.name='style'] Literal[value=/${COLOR_FN}/]`,
    message: 'Dilarang memakai rgb()/hsl() di style. Pakai variabel CSS dari tokens.css.',
  },
  {
    selector: `JSXAttribute[name.name='className'] Literal[value=/\\b(bg|text|from|to|via)-gradient|\\bbackdrop-blur/]`,
    message: 'Gradient dan blur latar dilarang (design_system.anti_slop).',
  },
];

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ['apps/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': ['error', ...bannedStyleSelectors],
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'lucide-react',
              message: 'Import ikon hanya lewat src/components/icons.',
            },
          ],
        },
      ],
      // jsx-a11y didaftarkan oleh eslint-config-next; di sini hanya dinaikkan jadi error.
      'jsx-a11y/alt-text': 'error',
      'jsx-a11y/anchor-is-valid': 'error',
      'jsx-a11y/click-events-have-key-events': 'error',
      'jsx-a11y/label-has-associated-control': 'error',
      'jsx-a11y/no-autofocus': 'error',
      'jsx-a11y/no-static-element-interactions': 'error',
    },
  },
  {
    files: ['apps/kompres/src/components/icons/**'],
    rules: { 'no-restricted-imports': 'off' },
  },
  {
    settings: { next: { rootDir: 'apps/kompres' } },
  },
  globalIgnores([
    '**/node_modules/**',
    '**/.next/**',
    '**/dist/**',
    'packages/db/src/generated/**',
    'apps/kompres/next-env.d.ts',
  ]),
]);

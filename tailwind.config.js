/* Design tokens from the Stitch design system (stitch/tailwind.config.js, stitch/DESIGN.md).
   Colours switch with the theme through CSS variables in src/index.css, so one class covers light and dark. */
const v = (n) => `rgb(var(--c-${n}) / <alpha-value>)`;
const themed = ['primary', 'on-primary', 'error', 'error-container', 'on-error-container', 'background', 'surface',
  'surface-container-lowest', 'surface-container-low', 'surface-container', 'surface-container-high', 'surface-container-highest',
  'on-surface', 'on-surface-variant', 'outline', 'outline-variant', 'selection-tint', 'inverse-surface', 'inverse-on-surface',
  /* surfaces Stitch gives a different step in light and dark */
  'card', 'field', 'menu', 'sub'];
const sans = ['"Plus Jakarta Sans Variable"', 'system-ui', 'sans-serif'];

export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        accent: v('accent'), 'accent-hover': v('accent-hover'), 'btn-primary': v('btn-primary'),
        ...Object.fromEntries(themed.map((n) => [n, v(n)])),
      },
      borderRadius: { none: '0px', xs: '2px', sm: '4px', DEFAULT: '6px', md: '8px', lg: '12px', full: '9999px' },
      spacing: { 'gutter-xs': '4px', 'gutter-sm': '8px', 'gutter-md': '12px', 'gutter-lg': '16px', 'gutter-xl': '24px', section: '32px', 'page-margin': '16px' },
      fontFamily: { headline: sans, title: sans, body: sans, label: sans, mono: ['"JetBrains Mono Variable"', 'ui-monospace', 'monospace'] },
      fontSize: {
        'headline-lg': ['20px', { lineHeight: '26px', letterSpacing: '-0.3px', fontWeight: '700' }],
        'headline-md': ['16px', { lineHeight: '22px', letterSpacing: '-0.2px', fontWeight: '600' }],
        'title-sm': ['14px', { lineHeight: '20px', letterSpacing: '-0.1px', fontWeight: '600' }],
        'body-md': ['13px', { lineHeight: '18px', letterSpacing: '0px', fontWeight: '400' }],
        'body-sm': ['12px', { lineHeight: '16px', letterSpacing: '0px', fontWeight: '400' }],
        'label-lg': ['12px', { lineHeight: '16px', letterSpacing: '0.1px', fontWeight: '600' }],
        'label-sm': ['12px', { lineHeight: '14px', letterSpacing: '0.2px', fontWeight: '500' }],
        'mono-lg': ['16px', { lineHeight: '22px', letterSpacing: '-0.2px', fontWeight: '600' }],
        'mono-md': ['12px', { lineHeight: '16px', letterSpacing: '0px', fontWeight: '500' }],
        'mono-sm': ['12px', { lineHeight: '14px', letterSpacing: '0px', fontWeight: '400' }],
      },
      transitionDuration: { 'state-change': '100ms', 'surface-enter': '180ms', 'surface-exit': '120ms' },
      transitionTimingFunction: { 'state-change': 'ease-out', 'surface-enter': 'cubic-bezier(0.2, 0, 0, 1)', 'surface-exit': 'cubic-bezier(0.3, 0, 1, 1)' },
    },
  },
};

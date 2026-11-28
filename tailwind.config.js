/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: '#F7F4EC',
        paperDeep: '#EFEADD',
        ink: '#14213D',
        green: '#123B32',
        greenLight: '#1D5A4B',
        accent: '#A8532B',
        line: '#D8D2C3',
        muted: '#6B6A63'
      },
      fontFamily: {
        display: ['"Fraunces"', 'Georgia', 'serif'],
        sans: ['"Inter"', 'system-ui', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace']
      },
      boxShadow: {
        fine: '0 1px 0 rgba(20,33,61,0.06)'
      },
      maxWidth: {
        page: '1180px'
      }
    }
  },
  plugins: []
};

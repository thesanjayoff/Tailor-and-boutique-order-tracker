/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        parchment: '#FAF7F2',
        card: '#FFFFFF',
        ink: '#1C1B22',
        muted: '#6B665F',
        hairline: '#E7DFD3',
        zari: {
          DEFAULT: '#8B2635',
          dark: '#6E1C28',
          soft: '#F5E8EA',
        },
        gold: {
          DEFAULT: '#B47B2B',
          soft: '#FBF3E4',
        },
        sage: {
          DEFAULT: '#2F6F4E',
          soft: '#E7F2EC',
        },
        slate: {
          soft: '#ECEEF2',
        },
      },
      fontFamily: {
        sans: ['"Atkinson Hyperlegible"', '"Noto Sans Tamil"', 'system-ui', 'sans-serif'],
        tamil: ['"Noto Sans Tamil"', '"Atkinson Hyperlegible"', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        card: '16px',
        pill: '9999px',
      },
      boxShadow: {
        soft: '0 2px 12px rgba(28, 27, 34, 0.05)',
        raised: '0 8px 28px rgba(28, 27, 34, 0.10)',
      },
    },
  },
  plugins: [],
};

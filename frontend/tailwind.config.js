/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', '"Trebuchet MS"', 'Roboto', 'sans-serif'],
        mono: ['"JetBrains Mono"', '"Fira Code"', 'ui-monospace', 'monospace'],
      },
      transitionDuration: {
        400: '400ms',
      },
      colors: {
        tv: {
          bg: '#0F141C',
          dark: '#131722',
          card: '#1E222D',
          hover: '#262B38',
          border: '#2A2E39',
          blue: '#2962FF',
          'blue-hover': '#1E53E5',
          green: '#089981',
          'green-bg': 'rgba(8, 153, 129, 0.12)',
          red: '#F23645',
          'red-bg': 'rgba(242, 54, 69, 0.12)',
          text: '#D1D4DC',
          muted: '#787B86',
        },
        slate: {
          950: '#0F141C',
          900: '#131722',
          850: '#181C26',
          800: '#1E222D',
          700: '#2A2E39',
          600: '#363A45',
          500: '#787B86',
          400: '#9598A1',
          300: '#B2B5BE',
          200: '#D1D4DC',
          100: '#F0F3FA',
        }
      }
    },
  },
  plugins: [],
}

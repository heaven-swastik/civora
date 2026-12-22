/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        night: '#0a1128',
        ink: '#f4f1ec',
        mist: '#b9c3d9',
        alert: '#ff6a4d',
        calm: '#9fe3ff',
        dawn: '#ffd9a0',
      },
      fontFamily: {
        brand: ['Unbounded', 'Outfit', 'system-ui', 'sans-serif'],
        sans: ['Outfit', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
};

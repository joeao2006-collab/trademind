import type { Config } from 'tailwindcss'

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Day-state palette. Chosen to stay distinguishable in both themes and
        // for the most common forms of color-vision deficiency.
        day: {
          green: '#16a34a',
          yellow: '#ca8a04',
          red: '#dc2626',
          nonTrading: '#e2e8f0',
          missing: '#334155',
          preTracking: '#f8fafc',
        },
      },
    },
  },
  plugins: [],
} satisfies Config

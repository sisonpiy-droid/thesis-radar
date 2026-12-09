import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        serif: ['"Newsreader"', 'Georgia', 'Cambria', 'serif'],
        display: ['"Plus Jakarta Sans"', '"Inter"', 'system-ui', 'sans-serif'],
        sans: ['"Inter"', '"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        canvas: '#F5F2EB',
        surface: '#FFFFFF',
        inset: '#EFECE4',
        hairline: '#E6E1D6',
        ink: {
          primary: '#1C1B18',
          secondary: '#4F4C45',
          muted: '#7D786F',
        },
        cobalt: {
          DEFAULT: '#254EDB',
          hover: '#1E3FB3',
        },
        verified: '#157363',
        assumption: '#B45309',
        risk: '#BE123C',
      },
    },
  },
  plugins: [],
};

export default config;

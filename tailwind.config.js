module.exports = {
  content: ['./pages/**/*.{js,jsx}', './components/**/*.{js,jsx}', './lib/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        pistachio: {
          50: '#f6faf0',
          100: '#eaf4dc',
          200: '#d4e8b9',
          300: '#b9d98f',
          400: '#93c572',
          500: '#76ab55',
          600: '#5a8c3f',
          700: '#46693a'
        },
        forest: {
          50: '#f1f6f3',
          100: '#dbe8e0',
          200: '#b5cfbf',
          600: '#2f6a4b',
          700: '#26563d',
          800: '#1d4430',
          900: '#14301f',
          950: '#0c2014'
        },
        ink: {
          400: '#8a928d',
          500: '#6b746f',
          600: '#4f5853',
          700: '#3b4440',
          800: '#2b3330',
          900: '#1d2421'
        },
        paper: '#f6f8f4'
      },
      fontFamily: {
        sans: ['"Segoe UI"', 'ui-sans-serif', 'system-ui', '-apple-system', 'Roboto', '"Helvetica Neue"', 'Arial', 'sans-serif']
      },
      boxShadow: {
        card: '0 1px 2px rgba(20, 48, 31, 0.05), 0 4px 14px rgba(20, 48, 31, 0.05)',
        pop: '0 12px 40px rgba(20, 48, 31, 0.18)'
      }
    }
  },
  plugins: []
};

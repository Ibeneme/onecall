/** @type {import('tailwindcss').Config} */
module.exports = {
  // Every file that uses className must match one of these.
  content: ['./*.{js,jsx,ts,tsx}', './{app,src,components}/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: { extend: {} },
  plugins: [],
};

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./App.tsx",
    "./app/**/*.{js,jsx,ts,tsx}",
    "./src/**/*.{js,jsx,ts,tsx}",
    "./node_modules/@fcador/apx-ds/src/components/**/*.{js,jsx,ts,tsx}",
  ],
  presets: [require("nativewind/preset"), require("@fcador/apx-ds/preset/tailwind")],
  theme: {
    extend: {},
  },
  plugins: [],
};

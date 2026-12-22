/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      // "white" is now ink and "black" a soft periwinkle, so existing tints and borders work on light surfaces
      colors: { white: "#1b2559", black: "#8d99c4" },
      fontFamily: {
        sans: ['"DM Sans"', "system-ui", "sans-serif"],
        mono: ['"DM Sans"', "system-ui", "sans-serif"],
        display: ['"Bricolage Grotesque"', '"DM Sans"', "sans-serif"],
      },
      boxShadow: { "2xl": "0 18px 40px -18px rgba(47,75,216,.28)", xl: "0 10px 26px -14px rgba(47,75,216,.25)" },
    },
  },
  plugins: [],
};

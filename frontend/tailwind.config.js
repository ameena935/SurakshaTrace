/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '"Poppins"', "system-ui", "sans-serif"],
      },
      colors: {
        navy: {
          DEFAULT: "#0F172A",
          deep: "#0B1120",
          card: "#111827",
        },
        brand: {
          orange: "#F97316",
          amber: "#FB923C",
          cream: "#FFFBF5",
        },
      },
      keyframes: {
        fadeUp: {
          "0%": { opacity: "0", transform: "translateY(12px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        "fade-up": "fadeUp 0.35s ease-out both",
      },
    },
  },
  plugins: [],
};

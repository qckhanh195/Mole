/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["class", '[data-theme="dark"]'],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        app: {
          base: "var(--bg-base)",
          surface: "var(--bg-surface)",
          subtle: "var(--bg-surface-subtle)",
          elevated: "var(--bg-elevated)",
          border: "var(--border-subtle)",
          borderHover: "var(--border-hover)",
          text: "var(--text-primary)",
          secondary: "var(--text-secondary)",
          muted: "var(--text-muted)",
          primary: "var(--primary)",
          primaryHover: "var(--primary-hover)",
          primaryFg: "var(--primary-fg)",
        },
      },
    },
  },
  plugins: [],
};

const tokens = (name, levels) => Object.fromEntries(levels.map(level => [level, `rgb(var(--${name}-${level}) / <alpha-value>)`]));
module.exports = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        panel: "rgb(var(--panel) / <alpha-value>)",
        slate: tokens("slate", [50,100,200,300,400,500,600,700,800,900]),
        indigo: tokens("indigo", [50,100,200,300,500,600,700,800]),
        emerald: tokens("emerald", [50,200,600,700,800]),
        amber: tokens("amber", [50,200,600,800]),
        red: tokens("red", [50,200,700,800,900]),
      },
      fontFamily: {
        sans: ["var(--font-sans)", "Inter", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "system-ui", "sans-serif"],
        accent: ["var(--font-accent)", "Georgia", "serif"],
      },
      boxShadow: {
        card: "var(--shadow)",
        lift: "0 12px 32px rgb(15 20 40 / .14)",
        glow: "0 8px 22px -6px rgb(43 76 214 / .45)",
      },
    },
  },
};

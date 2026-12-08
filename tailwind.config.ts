import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: { 950: "#05070a", 900: "#0a0e14", 850: "#0e131b", 800: "#131a24", 700: "#1c2533", 600: "#2a3546" },
        signal: { DEFAULT: "#f5b83d", dim: "#a37a28" },
        up: "#3ddc97",
        down: "#ff5c7a",
        cyan: { glow: "#5ee7ff" },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
};
export default config;

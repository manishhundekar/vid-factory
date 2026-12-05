import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        display: ["var(--font-display)", "system-ui", "sans-serif"],
        sans: ["var(--font-body)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      colors: {
        canvas: "#090a0c",
        panel: "#111317",
        surface: "#171a20",
        elevated: "#1e222a",
        inputbg: "#0c0e11",
        tungsten: {
          DEFAULT: "#e5a00d",
          hover: "#f0b024",
          ink: "#111317",
        },
      },
    },
  },
  plugins: [],
};

export default config;

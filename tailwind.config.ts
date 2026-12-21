import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    container: {
      center: true,
      padding: "1.5rem",
      screens: { "2xl": "1440px" },
    },
    extend: {
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        forest: {
          950: "#030b08",
          900: "#05130d",
          800: "#082017",
          700: "#0c2e21",
          600: "#123f2d",
        },
        emerald: {
          glow: "#34d399",
        },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "var(--font-sans)", "sans-serif"],
        serif: ["var(--font-serif)", "Georgia", "serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      borderRadius: {
        "4xl": "2rem",
        xl: "calc(var(--radius) + 2px)",
        lg: "var(--radius)",
        md: "calc(var(--radius) - 4px)",
        sm: "calc(var(--radius) - 8px)",
      },
      boxShadow: {
        "glow-emerald": "0 0 45px -14px rgba(16, 185, 129, 0.55)",
        "glow-amber": "0 0 45px -14px rgba(245, 158, 11, 0.45)",
        "glow-soft": "0 20px 60px -30px rgba(0, 0, 0, 0.8)",
        "inner-top": "inset 0 1px 0 0 rgba(255, 255, 255, 0.06)",
        tile: "inset 0 1px 0 0 rgba(255, 255, 255, 0.045)",
        card:
          "inset 0 1px 0 0 rgba(255, 255, 255, 0.06), 0 34px 80px -42px rgba(0, 0, 0, 0.95), 0 0 0 1px rgba(0, 0, 0, 0.35)",
        "card-hover":
          "inset 0 1px 0 0 rgba(255, 255, 255, 0.09), 0 40px 90px -40px rgba(0, 0, 0, 1), 0 0 80px -36px rgba(16, 185, 129, 0.5)",
        "glow-ring": "0 0 0 1px rgba(52, 211, 153, 0.22), 0 16px 44px -18px rgba(16, 185, 129, 0.6)",
      },
      keyframes: {
        "fade-up": {
          from: { opacity: "0", transform: "translateY(10px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "fade-in": {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        "pulse-ring": {
          "0%": { transform: "scale(0.9)", opacity: "0.7" },
          "70%": { transform: "scale(1.6)", opacity: "0" },
          "100%": { transform: "scale(1.6)", opacity: "0" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
        "step-scan": {
          "0%": { transform: "translateX(-100%)" },
          "100%": { transform: "translateX(350%)" },
        },
        "soft-bounce": {
          "0%, 80%, 100%": { transform: "translateY(0)", opacity: "0.4" },
          "40%": { transform: "translateY(-4px)", opacity: "1" },
        },
        "flash-ring": {
          "0%": { boxShadow: "0 0 0 0 rgba(52, 211, 153, 0.55)" },
          "100%": { boxShadow: "0 0 0 10px rgba(52, 211, 153, 0)" },
        },
        "float-slow": {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-6px)" },
        },
        "spin-slow": {
          from: { transform: "rotate(0deg)" },
          to: { transform: "rotate(360deg)" },
        },
        aurora: {
          "0%": { transform: "translate3d(0, 0, 0) scale(1)" },
          "50%": { transform: "translate3d(4%, -3%, 0) scale(1.08)" },
          "100%": { transform: "translate3d(-3%, 4%, 0) scale(0.96)" },
        },
        "pulse-soft": {
          "0%, 100%": { opacity: "0.55" },
          "50%": { opacity: "1" },
        },
        "sheen-sweep": {
          "0%": { transform: "translateX(-120%) skewX(-18deg)" },
          "100%": { transform: "translateX(220%) skewX(-18deg)" },
        },
      },
      animation: {
        "fade-up": "fade-up 0.5s cubic-bezier(0.22, 1, 0.36, 1) both",
        "fade-in": "fade-in 0.35s ease-out both",
        "pulse-ring": "pulse-ring 1.8s cubic-bezier(0.2, 0.6, 0.4, 1) infinite",
        shimmer: "shimmer 1.8s linear infinite",
        "step-scan": "step-scan 1.6s ease-in-out infinite",
        "soft-bounce": "soft-bounce 1.2s ease-in-out infinite",
        "flash-ring": "flash-ring 0.9s ease-out 1",
        "float-slow": "float-slow 6s ease-in-out infinite",
        "spin-slow": "spin-slow 18s linear infinite",
        aurora: "aurora 24s ease-in-out infinite alternate",
        "aurora-slow": "aurora 36s ease-in-out infinite alternate-reverse",
        "pulse-soft": "pulse-soft 3.4s ease-in-out infinite",
        "sheen-sweep": "sheen-sweep 1.1s cubic-bezier(0.22, 1, 0.36, 1)",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};

export default config;

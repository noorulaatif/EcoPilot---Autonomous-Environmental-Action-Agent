import type { Metadata, Viewport } from "next";
import { Inter, Instrument_Serif, JetBrains_Mono, Sora } from "next/font/google";
import { Toaster } from "sonner";

import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const sora = Sora({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-serif",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "EcoPilot — Autonomous Environmental Action Agent",
  description:
    "EcoPilot is an autonomous environmental action agent: live weather + AQI tools, a manual ReAct loop, long-term health memory, NVIDIA NIM reasoning and hard safety guardrails — Advice, AQI, Weather and one Eco Action.",
  applicationName: "EcoPilot",
  keywords: [
    "EcoPilot",
    "AI agent",
    "ReAct",
    "air quality",
    "AQI",
    "NVIDIA NIM",
    "Open-Meteo",
    "sustainability",
  ],
  authors: [{ name: "EcoPilot" }],
  openGraph: {
    title: "EcoPilot — Autonomous Environmental Action Agent",
    description:
      "A chatbot only replies. EcoPilot decides, calls live tools, remembers your health profile, applies safety guardrails and acts.",
    type: "website",
    siteName: "EcoPilot",
  },
  twitter: {
    card: "summary_large_image",
    title: "EcoPilot — Autonomous Environmental Action Agent",
    description:
      "Live AQI + weather tools, ReAct reasoning loop, health memory, safety guardrails and one eco action per answer.",
  },
  icons: {
    icon: "/icon.svg",
  },
};

export const viewport: Viewport = {
  themeColor: "#030d09",
  width: "device-width",
  initialScale: 1,
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`dark ${inter.variable} ${sora.variable} ${instrumentSerif.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen bg-background font-sans text-foreground antialiased">
        {children}
        <Toaster
          theme="dark"
          position="top-center"
          richColors
          closeButton
          toastOptions={{
            style: {
              background: "rgba(6, 22, 16, 0.92)",
              border: "1px solid rgba(52, 211, 153, 0.24)",
              color: "#ecfdf5",
              backdropFilter: "blur(18px)",
              boxShadow: "0 24px 60px -24px rgba(0,0,0,0.9), inset 0 1px 0 0 rgba(255,255,255,0.06)",
            },
          }}
        />
      </body>
    </html>
  );
}

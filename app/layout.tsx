import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Sora } from "next/font/google";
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
  themeColor: "#04100b",
  width: "device-width",
  initialScale: 1,
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`dark ${inter.variable} ${sora.variable} ${jetbrainsMono.variable}`}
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
              background: "#07130e",
              border: "1px solid rgba(52, 211, 153, 0.22)",
              color: "#ecfdf5",
            },
          }}
        />
      </body>
    </html>
  );
}

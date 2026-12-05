import type { Metadata } from "next";
import { DM_Sans, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const displayFont = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-display",
});

const bodyFont = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-body",
});

const monoFont = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: "Reel Factory — Multi-Style Video & Cinema Studio",
  description:
    "Flexible cloud vertical video studio for Photorealistic Cinema, Realistic Human Presenters, 3D/2D Cartoons, and India News Reels powered by HyperFrames, Remotion, Kokoro/Indic TTS, and Cloudflare R2.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${displayFont.variable} ${bodyFont.variable} ${monoFont.variable}`}
    >
      <body className="antialiased bg-canvas text-[#f3f4f6] font-sans selection:bg-tungsten/30 selection:text-white">
        {children}
      </body>
    </html>
  );
}

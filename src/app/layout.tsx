import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "India Cinematic Reel Factory — Cloud Combo 2",
  description:
    "100% Cloud India News & Instagram/YouTube Trending Reel Generator powered by HyperFrames, Remotion, Kokoro/Indic TTS, and Cloudflare R2.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}

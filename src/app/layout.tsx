import type { Metadata } from "next";
import { dmSerifText, ibmPlexMono, inter } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "Transcript Shield — Browser-based transcript redaction",
  description:
    "Redact PII and fix diarization locally in your browser before sharing transcripts.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${dmSerifText.variable} ${ibmPlexMono.variable}`}
    >
      <body>{children}</body>
    </html>
  );
}

import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Clicky — Mechanical keyboard sound simulator",
  description:
    "Ultra-low-latency mechanical keyboard and mouse click sounds with layered Web Audio, switch profiles, and desktop install.",
  applicationName: "Clicky",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Clicky",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  themeColor: "#06080d",
  colorScheme: "dark",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full scroll-smooth antialiased dark`}
    >
      <body className="min-h-full flex flex-col bg-[#06080d] text-slate-200">{children}</body>
    </html>
  );
}

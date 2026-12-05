import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Navbar } from "@/components/Navbar";
import { PwaRegister } from "@/components/PwaRegister";

export const metadata: Metadata = {
  title: "ULTRON — Personal Voice AI",
  description:
    "Futuristic personal voice AI assistant powered by Gemini 2.5 Flash & ElevenLabs.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "ULTRON",
  },
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#ff3046",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark h-full antialiased">
      <body className="min-h-full bg-[#040507] text-[#f4f6fb] hud-grid flex flex-col selection:bg-[#ff3046]/30 selection:text-white">
        <PwaRegister />
        <Navbar />
        <main className="flex-1 pb-24 md:pb-8">{children}</main>
      </body>
    </html>
  );
}

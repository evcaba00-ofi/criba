import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Cabecera } from "@/components/cabecera";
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
  title: "Criba",
  description: "Revisión automática de entregas técnicas de candidatos.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col overflow-x-hidden">
        <Cabecera />
        {children}
      </body>
    </html>
  );
}

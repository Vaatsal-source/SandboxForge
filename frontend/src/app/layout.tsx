import type { Metadata } from "next";
import { Syncopate, Roboto_Mono } from "next/font/google";
import "./globals.css";

const display = Syncopate({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["400", "700"],
});

const mono = Roboto_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: ["400", "500", "700"],
});

export const metadata: Metadata = {
  title: "Sandbox Forge | Autonomous debugging in a sandbox",
  description:
    "Describe the code you need. An AI agent writes it, runs it in an isolated Docker sandbox, reads the errors and fixes them until it works.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${display.variable} ${mono.variable} h-full`}>
      <body className="min-h-full flex flex-col">
        {children}
        <div className="grain" aria-hidden="true" />
      </body>
    </html>
  );
}

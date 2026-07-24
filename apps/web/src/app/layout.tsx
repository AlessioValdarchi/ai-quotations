import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI Quotations",
  description: "Gestione preventivi per rivenditore di macchine agricole",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="it">
      <body>{children}</body>
    </html>
  );
}

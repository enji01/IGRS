import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Integrated Game Rating System (IGRS)",
  description:
    "Simulasi sistem pendukung klasifikasi usia game berstandar IGRS Indonesia.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-canvas text-ink">
        {children}
      </body>
    </html>
  );
}

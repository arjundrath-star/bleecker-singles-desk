import type { Metadata } from "next";
import { Archivo } from "next/font/google";
import "./globals.css";
import Toast from "@/components/Toast";

const archivo = Archivo({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-archivo",
});

export const metadata: Metadata = {
  title: "Singles Desk",
  description: "Scan to list, availability guard and price watch for Bleecker Trading singles.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={archivo.variable}>
      <body>
        {children}
        <Toast />
      </body>
    </html>
  );
}

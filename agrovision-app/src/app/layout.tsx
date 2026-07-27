import type { Metadata } from "next";
import { Playfair_Display, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const playfairDisplay = Playfair_Display({
  variable: "--font-playfair-display",
  subsets: ["latin"],
  display: "swap",
});

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta-sans",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Fruitelligence — Digitizing the Date Ecosystem",
  description: "Revolutionizing direct-to-consumer date trading, geo-tagged palm tree tracking, and AI-assisted date quality grading.",
  keywords: ["Fruitelligence", "Date farming Pakistan", "Aseel dates", "Ajwa dates", "Agriculture digitization", "Orchard traceability"],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${playfairDisplay.variable} ${plusJakartaSans.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-body bg-background-light text-foreground">
        {children}
      </body>
    </html>
  );
}

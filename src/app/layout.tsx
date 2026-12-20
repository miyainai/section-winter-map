import type { Metadata, Viewport } from "next";
import { Fredoka, Nunito } from "next/font/google";
import "leaflet/dist/leaflet.css";
import "./globals.css";

const display = Fredoka({ variable: "--font-display", subsets: ["latin"], weight: ["500", "600"] });
const body = Nunito({ variable: "--font-body", subsets: ["latin"] });

const section = process.env.NEXT_PUBLIC_SECTION_NAME || "Section C";

export const metadata: Metadata = {
  title: `Where's ${section}? ❄️ Winter Break Map`,
  description: `See where ${section} is over winter break and find people to meet up with.`,
  // travel plans shouldn't show up in search results
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#dcecff",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}

import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Cairo, Plus_Jakarta_Sans } from "next/font/google";
import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";
import { DirectionProvider } from "@/components/shell/DirectionContext";
import { AppShell } from "@/components/shell/AppShell";
import { SwRegister } from "@/components/pwa/SwRegister";
import { ZoomGuard } from "@/components/layout/ZoomGuard";

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

const cairo = Cairo({
  variable: "--font-cairo",
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700", "800"],
});

export const metadata: Metadata = {
  title: "Along — شارك رحلتك على طريقتك | Carpool your way.",
  description:
    "منصة مشاركة الرحلات الذكية بين المدن والجامعات المصرية | Map-first peer-to-peer carpooling platform.",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  minimumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: "#1E90FF",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ar"
      dir="rtl"
      suppressHydrationWarning
      className={`${plusJakarta.variable} ${cairo.variable} h-full antialiased`}
    >
      <body className="h-full overflow-hidden bg-[#F7F9FC] text-[#050412]">
        <ZoomGuard />
        <SwRegister />
        <DirectionProvider>
          <Suspense
            fallback={
              <div className="flex h-[100dvh] w-screen items-center justify-center bg-[#F7F9FC] text-sm font-medium text-[#5E6878]">
                جاري تحميل Along...
              </div>
            }
          >
            <AppShell>{children}</AppShell>
          </Suspense>
        </DirectionProvider>
      </body>
    </html>
  );
}

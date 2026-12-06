import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Geist } from "next/font/google";
import { ThemeProvider } from "next-themes";
import { Toaster } from "sonner";
import "./globals.css";

const fonte = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
// Títulos dos documentos impressos.
const serifa = Cormorant_Garamond({ variable: "--font-doc", subsets: ["latin"], weight: ["500", "600"] });

export const metadata: Metadata = {
  title: "TCH Gestão · TCH Experience",
  description: "Controle comercial, de serviços e de marketing da TCH Experience.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icone-192.png", apple: "/icone-180.png" },
  appleWebApp: { capable: true, title: "TCH Gestão", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = { themeColor: "#181614" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning className={`${fonte.variable} ${serifa.variable} antialiased`}>
      <body>
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} storageKey="tch-tema">
          {children}
          <Toaster position="bottom-right" toastOptions={{ style: { borderRadius: 8 } }} />
        </ThemeProvider>
      </body>
    </html>
  );
}

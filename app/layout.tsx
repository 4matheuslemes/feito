import type { Metadata, Viewport } from "next";
import { Roboto } from "next/font/google";
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";

const roboto = Roboto({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-roboto",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Feito — Organização pessoal com IA",
  description: "Feito é um app pessoal de organização: transforme frases em tarefas, acompanhe finanças e hábitos. Feito com Next.js, TypeScript e Supabase.",
  metadataBase: new URL("https://checkfeito.vercel.app"),
  openGraph: {
    title: "Feito — Organização pessoal com IA",
    description: "Feito é um app pessoal de organização: transforme frases em tarefas, acompanhe finanças e hábitos. Feito com Next.js, TypeScript e Supabase.",
    url: "https://checkfeito.vercel.app",
    siteName: "Feito",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 627,
        alt: "Feito — Organização pessoal com IA",
      },
    ],
    locale: "pt_BR",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Feito — Organização pessoal com IA",
    description: "Feito é um app pessoal de organização: transforme frases em tarefas, acompanhe finanças e hábitos. Feito com Next.js, TypeScript e Supabase.",
    images: ["/og-image.png"],
  },
  appleWebApp: {
    capable: true,
    title: "Feito",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F7FAF5" },
    { media: "(prefers-color-scheme: dark)", color: "#0B0F0D" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      className={`${roboto.variable} h-full`}
      suppressHydrationWarning
    >
      <body className="min-h-dvh bg-surface font-sans text-on-surface antialiased">
        <ThemeProvider
          attribute="data-theme"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}

import type { Metadata } from "next";
import { Playfair_Display, Plus_Jakarta_Sans, Noto_Naskh_Arabic, Noto_Nastaliq_Urdu } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import "./globals.css";
import ServerKeepAlive from "@/components/motion/ServerKeepAlive";
import { ThemeProvider } from "@/components/layout/ThemeProvider";

const playfair = Playfair_Display({ variable: "--font-playfair-display", subsets: ["latin"], display: "swap" });
const jakarta = Plus_Jakarta_Sans({ variable: "--font-plus-jakarta-sans", subsets: ["latin"], display: "swap" });
const arabic = Noto_Naskh_Arabic({ variable: "--font-noto-naskh-arabic", subsets: ["arabic"], display: "swap" });
const urdu = Noto_Nastaliq_Urdu({ variable: "--font-noto-nastaliq-urdu", subsets: ["arabic"], weight: ["400", "700"], display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("metadata");
  return { title: t("title"), description: t("description") };
}

// Runs before visible content so returning visitors never see a theme flash.
const themeScript = `(function(){var t='orchard-dark';try{if(localStorage.getItem('fruitelligence_theme')==='orchard')t='orchard'}catch(e){}document.documentElement.dataset.theme=t;document.documentElement.style.colorScheme=t==='orchard-dark'?'dark':'light'})()`;

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const locale = await getLocale();
  const messages = await getMessages();
  return (
    <html lang={locale} dir={locale === "en" ? "ltr" : "rtl"} data-theme="orchard-dark" suppressHydrationWarning
      className={`${playfair.variable} ${jakarta.variable} ${arabic.variable} ${urdu.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-body bg-background-light text-foreground">
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <NextIntlClientProvider messages={messages} locale={locale}>
          <ThemeProvider>
            <ServerKeepAlive />
            {children}
          </ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}

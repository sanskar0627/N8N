import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { AppToaster } from "@/components/app-toaster";
import { shareMetadata } from "@/components/seo/page-metadata";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { TRPCReactProvider } from "@/trpc/client";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const title = "M9M | Visual workflow automation with AI steps";
const description =
  "M9M is a visual workflow builder. Draw the steps, connect AI models and apps, then run them by hand, on a schedule or when something happens.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: SITE_NAME,
  title: { default: title, template: `%s | ${SITE_NAME}` },
  description,
  authors: [{ name: "Sanskar Shukla", url: "https://sanskarshukla.com" }],
  creator: "Sanskar Shukla",
  publisher: "Sanskar Shukla",
  ...shareMetadata({ title, description }),
  verification: {
    other: { "msvalidate.01": "6AF50858F3D157E627AC5FAEE7C9E89E" },
  },
  robots: {
    index: true,
    follow: true,
    "max-video-preview": -1,
    "max-image-preview": "large",
    "max-snippet": -1,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable}`}>
      <body className="antialiased">
        <TRPCReactProvider>
          <NuqsAdapter>
            {children}
            <AppToaster />
          </NuqsAdapter>
        </TRPCReactProvider>
      </body>
    </html>
  );
}

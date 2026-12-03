import type { Metadata } from "next";
import "./globals.css";
import { SidebarLayout } from "@/components/sidebar-layout";
import { getSession } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Core Performance — Better Performance, Start Today",
  description: "Better Performance, Start Today — ระบบประเมินผลการทำงาน โดย ForeToday",
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const session = await getSession();

  return (
    <html lang="th" className="h-full">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=Noto+Sans+Thai:wght@300;400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body
        className="h-full antialiased"
        suppressHydrationWarning
      >
        <SidebarLayout session={session}>{children}</SidebarLayout>
      </body>
    </html>
  );
}

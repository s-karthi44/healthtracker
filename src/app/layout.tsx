import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PulseLift — Personal Workout & Health Hub",
  description: "Local-first personal workout logger, routine builder, sleep tracker, vitals hub, and grounded health coach.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen antialiased bg-[#090d16] text-slate-50">
        {children}
      </body>
    </html>
  );
}

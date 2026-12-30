import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Fitness OS — Habit, Macro & Workout Tracker",
  description: "Notion-style personal Fitness OS with habit streaks, consistency heatmap, macro tracker, weekly split, PRs, sleep, vitals, and Supabase persistence.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen antialiased bg-[#191919] text-slate-50">
        {children}
      </body>
    </html>
  );
}

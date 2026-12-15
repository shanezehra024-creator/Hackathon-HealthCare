import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ShifaCare Family Clinic — AI Booking Assistant",
  description: "Appointment booking and management for ShifaCare Family Clinic, Islamabad",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}

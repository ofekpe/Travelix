import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Travelix – Travel AI Assistant",
  description: "An agentic AI assistant for planning and optimizing your trips."
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-950 text-slate-50">
        {children}
      </body>
    </html>
  );
}


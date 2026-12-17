import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "3D AI Chatbot Studio",
  description: "Create, customize, train, and deploy interactive 3D AI chatbots.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col font-sans">{children}</body>
    </html>
  );
}

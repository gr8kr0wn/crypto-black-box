import type { Metadata } from "next";
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";
import Providers from "@/components/Providers";
import Shell from "@/components/Shell";


export const metadata: Metadata = {
  title: "Crypto Black Box: every pump has a history",
  description:
    "AI market forensics for Solana. Rebuilds the story behind every market move from CoinGecko data: timelines, narratives, relationships and reports you can verify.",
  openGraph: {
    title: "Crypto Black Box",
    description: "Don't just watch the market. Understand what's moving it.",
  },
  twitter: { card: "summary_large_image", title: "Crypto Black Box", description: "Every pump has a history. Every trend has a beginning." },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">
        <Providers>
          <Shell>{children}</Shell>
        </Providers>
      </body>
    </html>
  );
}

import type { Metadata } from "next";
import { Schibsted_Grotesk, Newsreader } from "next/font/google";
import "./globals.css";

const sans = Schibsted_Grotesk({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const serif = Newsreader({ subsets: ["latin"], variable: "--font-serif", style: ["normal", "italic"], display: "swap" });

const title = "Fine Print: the Solana long tail, read clause by clause";
const description =
  "A live census of the Solana long tail: volume that dwarfs liquidity, cloned tickers, who can still mint, freeze, pause or move holders' tokens, and which launches survive. CoinGecko onchain data checked against the Solana chain.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL ?? "https://fine-print-five.vercel.app"),
  title,
  description,
  openGraph: { title, description, siteName: "Fine Print", type: "website" },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${serif.variable}`}>
      <body>
        {children}
      </body>
    </html>
  );
}

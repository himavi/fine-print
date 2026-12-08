import type { Metadata } from "next";
import { Schibsted_Grotesk, Newsreader } from "next/font/google";
import "./globals.css";

const sans = Schibsted_Grotesk({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const serif = Newsreader({ subsets: ["latin"], variable: "--font-serif", style: ["normal", "italic"], display: "swap" });

export const metadata: Metadata = {
  title: "Fine Print: the Solana long tail, read clause by clause",
  description:
    "A live census of the Solana long tail: volume that dwarfs liquidity, cloned tickers, who can still mint, freeze, pause or move holders' tokens, and which launches survive. CoinGecko onchain data checked against the Solana chain.",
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

import Link from "next/link";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="masthead">
        <Link href="/" className="wordmark" aria-label="Fine Print home">
          Fine Print
        </Link>
        <nav aria-label="Main">
          <Link href="/">Census</Link>
          <Link href="/#cohorts">Launch cohorts</Link>
          <Link href="/token">Check a token</Link>
          <Link href="/wallet">Check my wallet</Link>
        </nav>
      </header>
      <main>{children}</main>
      <footer className="colophon">
        <p>
          Market, pool and holder data:{" "}
          <a href="https://www.coingecko.com/en/api?utm_source=fine-print&utm_medium=referral" target="_blank" rel="noreferrer">
            Powered by CoinGecko API
          </a>
          . Mint accounts, Token-2022 extensions and live balances: read directly from Solana mainnet over JSON-RPC.
        </p>
        <p>
          Fine Print describes what a token&apos;s code and markets allow. It is not investment advice and does not say whether to
          buy or sell anything.
        </p>
      </footer>
    </>
  );
}

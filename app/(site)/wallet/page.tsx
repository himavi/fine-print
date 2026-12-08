import { WalletCheck } from "@/components/WalletCheck";

export const metadata = { title: "Check my wallet | Fine Print" };

export default function WalletPage() {
  return (
    <>
      <h1 className="lede">What can issuers still do to the tokens in your wallet?</h1>
      <p className="reading" style={{ marginTop: 0 }}>
        Connect a Solana wallet or paste any address. Fine Print reads every token balance from the chain, prices it with CoinGecko
        and lists the powers each issuer still holds. It only reads your public address; nothing is signed or sent.
      </p>
      <WalletCheck />
    </>
  );
}

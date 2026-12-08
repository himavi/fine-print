import Link from "next/link";
import { TokenLookup } from "@/components/TokenLookup";

export default function NotAToken() {
  return (
    <>
      <h1 className="lede">That is not a Solana address.</h1>
      <p className="note">
        A Solana token mint address is 32 to 44 letters and digits, without 0, O, I or l. Paste one below, or start from the{" "}
        <Link href="/">census</Link>.
      </p>
      <TokenLookup />
    </>
  );
}

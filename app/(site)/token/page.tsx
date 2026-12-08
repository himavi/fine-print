import { TokenLookup } from "@/components/TokenLookup";
import Link from "next/link";

const EXAMPLES = [
  { mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", label: "JUP, a classic SPL token" },
  { mint: "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo", label: "PYUSD, a Token-2022 stablecoin with issuer powers" },
];

export default function TokenIndex() {
  return (
    <>
      <h1 className="lede">Read a token&apos;s fine print before it reads you.</h1>
      <TokenLookup />
      <p className="muted small" style={{ marginTop: 18 }}>
        Try:{" "}
        {EXAMPLES.map((e, i) => (
          <span key={e.mint}>
            {i > 0 && "; "}
            <Link href={`/token/${e.mint}`}>{e.label}</Link>
          </span>
        ))}
        , or pick any dot on the <Link href="/">census chart</Link>.
      </p>
    </>
  );
}

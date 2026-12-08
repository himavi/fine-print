import Link from "next/link";

export default function NotFound() {
  return (
    <main>
      <h1 className="lede">Nothing printed here.</h1>
      <p className="note">
        This page does not exist. Go to the <Link href="/">census</Link>, <Link href="/token">check a token</Link> or{" "}
        <Link href="/wallet">check a wallet</Link>.
      </p>
    </main>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function TokenLookup({ initial = "" }: { initial?: string }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [err, setErr] = useState<string | null>(null);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const s = v.trim().replace(/^.*\/(tokens|token|pools)\//, "").replace(/[?#].*$/, "");
        if (!ADDR.test(s)) {
          setErr("Paste a Solana mint address: 32 to 44 letters and digits, for example JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN.");
          return;
        }
        setErr(null);
        router.push(`/token/${s}`);
      }}
    >
      <div className="lookup">
        <input
          aria-label="Solana token mint address"
          placeholder="Token mint address"
          value={v}
          onChange={(e) => setV(e.target.value)}
          spellCheck={false}
          autoComplete="off"
        />
        <button type="submit">Read fine print</button>
      </div>
      {err && (
        <p className="small" style={{ color: "var(--stamp)" }} role="alert">
          {err}
        </p>
      )}
    </form>
  );
}

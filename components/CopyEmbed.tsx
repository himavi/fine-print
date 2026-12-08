"use client";

import { useEffect, useState } from "react";

export function CopyEmbed({ mint }: { mint: string }) {
  const [origin, setOrigin] = useState("https://your-deployment.vercel.app");
  const [copied, setCopied] = useState(false);
  useEffect(() => setOrigin(window.location.origin), []);
  const code = `<iframe src="${origin}/embed/${mint}" width="420" height="300" style="border:0" title="Fine Print token card" loading="lazy"></iframe>`;
  return (
    <div>
      <div className="embed-code">{code}</div>
      <button
        className="ghost"
        style={{ marginTop: 8, padding: "6px 12px" }}
        onClick={async () => {
          await navigator.clipboard.writeText(code);
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        }}
      >
        {copied ? "Copied" : "Copy embed code"}
      </button>{" "}
      <a href={`/embed/${mint}`} target="_blank" rel="noreferrer" className="small">
        Preview the card
      </a>
    </div>
  );
}

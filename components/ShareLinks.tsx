import { CopyLink } from "@/components/CopyLink";
import { xIntent } from "@/lib/share";

/** Plain share links: a prefilled X post and a copy button. No third-party scripts. */
export function ShareLinks({ text, url, embed }: { text: string; url: string; embed?: string }) {
  return (
    <div className="share" aria-label="Share">
      <a className="button ghost share-btn" href={xIntent(text, url)} target="_blank" rel="noreferrer">
        Share on X
      </a>
      <CopyLink url={url} />
      {embed && (
        <a className="small" href={embed}>
          Embed this card
        </a>
      )}
    </div>
  );
}

'use client';
import { useState } from 'react';

/** `text` may be a function: it is called on tap, so the text can be fresh. */
export function ShareButton({ title, text, label = 'Share', className }: { title: string; text?: string | (() => string | undefined); label?: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  async function share() {
    const url = location.href;
    const said = typeof text === 'function' ? text() : text;
    try {
      if (navigator.share) await navigator.share({ title, text: said, url });
      else {
        await navigator.clipboard.writeText(said ? `${said} ${url}` : url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      // user closed the share sheet, or clipboard was blocked: nothing to do
    }
  }
  return (
    <button type="button" className={className} onClick={share}>
      {copied ? 'Copied' : label}
    </button>
  );
}

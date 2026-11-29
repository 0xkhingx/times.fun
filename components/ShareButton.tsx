'use client';
import { useState } from 'react';

export function ShareButton({ title, text, label = 'Share', className }: { title: string; text?: string; label?: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  async function share() {
    const url = location.href;
    try {
      if (navigator.share) await navigator.share({ title, text, url });
      else {
        await navigator.clipboard.writeText(text ? `${text} ${url}` : url);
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

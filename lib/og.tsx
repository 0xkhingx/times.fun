import { ImageResponse } from 'next/og';
import { SITE_NAME } from './site';

export const ogSize = { width: 1200, height: 630 };

export function ogImage(title: string, hook: string, bg: string, fg: string) {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: 80,
          background: bg,
          color: fg,
        }}
      >
        <div style={{ fontSize: 36, opacity: 0.75 }}>{SITE_NAME}</div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: 112, fontWeight: 700, lineHeight: 1.05 }}>{title}</div>
          <div style={{ fontSize: 44, marginTop: 24, opacity: 0.85 }}>{hook}</div>
        </div>
      </div>
    ),
    ogSize,
  );
}

import type { PenType } from './logic';

type Ctx = CanvasRenderingContext2D;

export function rr(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

const line = (c: Ctx, x1: number, y1: number, x2: number, y2: number) => {
  c.beginPath();
  c.moveTo(x1, y1);
  c.lineTo(x2, y2);
  c.stroke();
};

export function drawPen(c: Ctx, x: number, y: number, ang: number, color: string, alpha: number, sc: number, glow: number, t: PenType, cap: boolean) {
  const L = t.L, w = t.w, tipLen = 22, bodyEnd = L / 2 - tipLen;
  c.save();
  c.translate(x, y);
  c.rotate(ang);
  c.scale(sc, sc);
  c.globalAlpha = alpha;
  c.lineCap = 'round';
  if (glow > 0) {
    c.save();
    c.globalAlpha = alpha * glow;
    c.strokeStyle = color;
    c.lineWidth = 7;
    rr(c, -L / 2 - 4, -w / 2 - 4, L + 8, w + 8, (w + 8) / 2);
    c.stroke();
    c.restore();
  }
  c.fillStyle = 'rgba(40,22,5,.3)';
  rr(c, -L / 2 + 3, -w / 2 + 5, L, w, w / 2);
  c.fill();
  if (t.style === 'clear') {
    c.fillStyle = 'rgba(246,248,251,.94)'; c.strokeStyle = 'rgba(0,0,0,.28)'; c.lineWidth = 1;
    rr(c, -L / 2, -w / 2, bodyEnd + L / 2, w, 3); c.fill(); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 1.5; line(c, -L / 2 + 4, -w / 4, bodyEnd - 3, -w / 4);
    c.strokeStyle = 'rgba(0,0,0,.12)'; c.lineWidth = 1; line(c, -L / 2 + 4, w / 4, bodyEnd - 3, w / 4);
    c.strokeStyle = color; c.lineWidth = 3; line(c, -L / 2 + 12, 1, bodyEnd - 4, 1);
  } else if (t.style === 'solid') {
    c.fillStyle = '#3b4049'; c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = 1;
    rr(c, -L / 2, -w / 2, bodyEnd + L / 2, w, w / 2.5); c.fill(); c.stroke();
    c.fillStyle = '#22252a'; rr(c, bodyEnd - 34, -w / 2 - 1, 32, w + 2, 4); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.12)'; c.lineWidth = 1.5;
    for (let gx = bodyEnd - 31; gx < bodyEnd - 4; gx += 5) line(c, gx, -w / 2 + 1, gx, w / 2 - 1);
    c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 2; line(c, -L / 2 + 6, -w / 4, bodyEnd - 40, -w / 4);
    c.strokeStyle = color; c.lineWidth = 2; line(c, -L / 2 + 20, w / 4 + 1, -L / 2 + 46, w / 4 + 1);
  } else {
    c.fillStyle = '#f3f0e6'; c.strokeStyle = 'rgba(0,0,0,.3)'; c.lineWidth = 1;
    rr(c, -L / 2, -w / 2, bodyEnd + L / 2, w, w / 2); c.fill(); c.stroke();
    c.strokeStyle = color; c.lineWidth = 2.5; line(c, -L / 2 + 14, 0, -L / 2 + 70, 0);
  }
  c.fillStyle = color;
  rr(c, -L / 2 - 1, -w / 2 + 1, 11, w - 2, 2);
  c.fill();
  // tip
  c.fillStyle = '#c9ced5'; c.strokeStyle = 'rgba(0,0,0,.3)'; c.lineWidth = 1;
  c.beginPath();
  c.moveTo(bodyEnd, -w / 2 + 1);
  c.lineTo(L / 2 - 5, -2);
  c.lineTo(L / 2 - 5, 2);
  c.lineTo(bodyEnd, w / 2 - 1);
  c.closePath();
  c.fill();
  c.stroke();
  c.fillStyle = '#2a2a2a';
  c.beginPath();
  c.arc(L / 2 - 3.5, 0, 2.2, 0, 6.28);
  c.fill();
  // cover
  if (cap) {
    const cs = bodyEnd - 14, cw = w + 3;
    c.fillStyle = color; c.strokeStyle = 'rgba(0,0,0,.35)';
    rr(c, cs, -cw / 2, L / 2 - cs + 2, cw, cw / 2.2); c.fill(); c.stroke();
    c.fillStyle = 'rgba(255,255,255,.28)'; rr(c, cs + 3, -cw / 2 + 2, L / 2 - cs - 6, cw / 3, 2); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 2.5; line(c, cs + 4, -cw / 2 - 1.5, cs + 24, -cw / 2 - 1.5);
  }
  c.restore();
}

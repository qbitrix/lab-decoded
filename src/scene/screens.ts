import type { FGState, ScopeState } from '../lab/types';
import { FG, FG_RANGE_LABEL, SCOPE, TDIV, VDIV, type InstSpec } from '../lab/layout';
import { sigAt, sigStats, fgFreq, fgVpp, fgOffset, type Sig } from '../lab/sim/analog';

const mk = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};
// shared canvases (also mirrored into the HTML cursor helper and guide)
export const scopeCanvas = mk(500, 400);
export const scopeLcdCanvas = mk(160, 120);
export const fgLcdCanvas = mk(400, 150);
export const dmmLcdCanvas = mk(320, 130);
export const rpsLcdCanvas = mk(360, 120);
export const amLcdCanvas = mk(300, 110);

// ── formatting like the instruments ──────────────────────────
export function fmtV(v: number) {
  return v < 1 ? `${+(v * 1000).toPrecision(3)}mV` : `${+v.toPrecision(3)}V`;
}
export function fmtT(t: number) {
  if (t >= 1e-3) return `${String(+(t * 1e3).toPrecision(3)).replace(/^0\./, '.')}mS`;
  return `${String(+(t * 1e6).toPrecision(3)).replace(/^0\./, '.')}uS`;
}
export function fmtF(f: number) {
  if (f >= 1e6) return `${(f / 1e6).toFixed(3)}MHz`;
  if (f >= 1e3) return `${(f / 1e3).toFixed(f >= 1e5 ? 1 : f >= 1e4 ? 2 : 2)}KHz`;
  return `${f.toFixed(f >= 100 ? 1 : 2)}Hz`;
}

// ── CRT ──────────────────────────────────────────────────────
type ChView = { sig: Sig; on: boolean };
function shown(sig: Sig, coupling: string, invert = false): Sig {
  if (coupling === 'GND') return { f: sig.f, dc: 0, h: [] };
  const k = invert ? -1 : 1;
  if (coupling === 'DC') return { f: sig.f, dc: sig.dc * k, h: sig.h.map((x) => ({ ...x, amp: x.amp * k })) };
  // AC: blocks DC, ~10 Hz high-pass on the harmonics
  return {
    f: sig.f,
    dc: 0,
    h: sig.h.map((x) => {
      const fr = x.n * sig.f, r = fr / Math.hypot(fr, 10);
      return { ...x, amp: x.amp * r * k, ph: x.ph + Math.atan2(10, fr) };
    }),
  };
}

export function drawScope(sc: ScopeState, s1: Sig, s2: Sig, now: number) {
  const ctx = scopeCanvas.getContext('2d')!;
  const W = 500, H = 400, D = 50;
  ctx.save();
  ctx.filter = 'none';
  ctx.fillStyle = sc.power ? '#525a55' : '#3a3d3b';
  ctx.fillRect(0, 0, W, H);
  // graticule (red-orange lines like the 801C)
  ctx.strokeStyle = 'rgba(214,92,70,0.85)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 10; i++) line(ctx, i * D + 0.5, 0, i * D + 0.5, H);
  for (let j = 0; j <= 8; j++) line(ctx, 0, j * D + 0.5, W, j * D + 0.5);
  for (let i = 0; i < 50; i++) {
    line(ctx, i * 10 + 0.5, H / 2 - 4, i * 10 + 0.5, H / 2 + 4);
  }
  for (let j = 0; j < 40; j++) line(ctx, W / 2 - 4, j * 10 + 0.5, W / 2 + 4, j * 10 + 0.5);
  ctx.setLineDash([2, 4]);
  line(ctx, 0, D * 0.5, W, D * 0.5);
  line(ctx, 0, H - D * 0.5, W, H - D * 0.5);
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(214,92,70,0.9)';
  ctx.font = '11px sans-serif';
  ctx.fillText('100', 4, D * 0.5 - 3);
  ctx.fillText('90', 4, D + 12);
  ctx.fillText('10', 4, H - D - 3);
  ctx.fillText('0%', 4, H - D * 0.5 + 12);
  if (!sc.power) return ctx.restore();

  const v1 = VDIV[sc.ch1.vdivIdx], v2 = VDIV[sc.ch2.vdivIdx];
  const d1 = shown(s1, sc.ch1.coupling), d2 = shown(s2, sc.ch2.coupling, sc.invert2);
  const blur = Math.abs(sc.focus - 0.5) * 7;
  ctx.filter = blur > 0.3 ? `blur(${blur.toFixed(1)}px)` : 'none';
  const a = 0.35 + sc.intensity * 0.65;
  ctx.strokeStyle = `rgba(150,255,160,${a})`;
  ctx.fillStyle = `rgba(150,255,160,${a * 0.55})`;
  ctx.shadowColor = 'rgba(80,255,110,0.9)';
  ctx.shadowBlur = 4 + 8 * sc.intensity;
  ctx.lineWidth = 2.4;
  ctx.lineJoin = 'round';
  const toY = (v: number, vd: number, ys: number) => H / 2 - (v / vd + ys) * D;

  if (sc.xy) {
    const T = 1 / s1.f;
    ctx.beginPath();
    for (let i = 0; i <= 400; i++) {
      const t = (i / 400) * T;
      const x = W / 2 + (sigAt(d2, t) / v2 + sc.xshift) * D, y = toY(sigAt(d1, t), v1, sc.ch1.yshift);
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.stroke();
    return ctx.restore();
  }

  const tdiv = TDIV[sc.timeIdx] / (sc.x10 ? 10 : 1);
  const src = sc.chSel === 1 ? { d: d1, vd: v1, ys: sc.ch1.yshift } : { d: d2, vd: v2, ys: sc.ch2.yshift };
  const T = 1 / s1.f;
  const st = sigStats(src.d);
  const level = sc.autoLevel ? (st.max + st.min) / 2 : (sc.level * 4 - src.ys) * src.vd;
  let t0: number | null = null;
  if (st.pp > 1e-6 && level > st.min && level < st.max) {
    let prev = sigAt(src.d, 0);
    for (let i = 1; i <= 720; i++) {
      const t = (i / 720) * T, v = sigAt(src.d, t);
      if ((sc.slope > 0 && prev < level && v >= level) || (sc.slope < 0 && prev > level && v <= level)) {
        t0 = t;
        break;
      }
      prev = v;
    }
  }
  // untriggered → free-running sweep: trace rolls across the screen
  if (t0 === null) t0 = ((now / 1000) * 0.37 * T * 3.1) % T;
  const tl = t0 - sc.xshift * tdiv;
  const cyclesOnScreen = (10 * tdiv) / T;

  const trace = (d: Sig, vd: number, ys: number) => {
    if (cyclesOnScreen > 90) {
      // too many cycles to resolve → a solid band, as on a real CRT
      const s = sigStats(d);
      const y1 = toY(s.max, vd, ys), y2 = toY(s.min, vd, ys);
      ctx.fillRect(0, Math.min(y1, y2), W, Math.max(2, Math.abs(y2 - y1)));
      return;
    }
    ctx.beginPath();
    const N = 900;
    for (let i = 0; i <= N; i++) {
      const x = (i / N) * W, t = tl + (x / D) * tdiv;
      const y = Math.max(-20, Math.min(H + 20, toY(sigAt(d, t), vd, ys)));
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.stroke();
  };
  if (sc.dual || sc.chSel === 1) trace(d1, v1, sc.ch1.yshift);
  if (sc.dual || sc.chSel === 2) trace(d2, v2, sc.ch2.yshift);
  ctx.restore();
}
function line(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

// ── 801C status LCD ──────────────────────────────────────────
export function drawScopeLcd(sc: ScopeState) {
  const c = scopeLcdCanvas.getContext('2d')!;
  c.fillStyle = sc.power ? '#f4f4f0' : '#2a2a2a';
  c.fillRect(0, 0, 160, 120);
  if (!sc.power) return;
  c.fillStyle = '#1b3f8f';
  c.font = 'bold 13px monospace';
  c.fillText('▼Scientech', 30, 15);
  const box = (x: number, y: number, w: number, h: number, bg: string, t1: string, t2: string) => {
    c.fillStyle = bg;
    c.fillRect(x, y, w, h);
    c.fillStyle = '#fff';
    c.textAlign = 'center';
    c.font = 'bold 15px monospace';
    c.fillText(t1, x + w / 2, y + h / 2 - 3);
    c.fillText(t2, x + w / 2, y + h / 2 + 14);
    c.textAlign = 'left';
  };
  const v = (x: ScopeState['ch1']) => (x.coupling === 'GND' ? 'GND' : fmtV(VDIV[x.vdivIdx]).replace('mV', 'mV'));
  box(6, 22, 72, 50, '#1f57c7', 'CH1', v(sc.ch1));
  box(82, 22, 72, 50, '#1e9e3a', 'CH2', v(sc.ch2));
  box(6, 76, 148, 40, '#d6262a', sc.xy ? 'X-Y MODE' : 'Time Base', sc.xy ? '' : fmtT(TDIV[sc.timeIdx] / (sc.x10 ? 10 : 1)));
}

// ── 4061 LCD (20×4 character module) ─────────────────────────
export function drawFgLcd(fg: FGState) {
  const c = fgLcdCanvas.getContext('2d')!;
  c.fillStyle = fg.power ? '#b5e03c' : '#6f7d3a';
  c.fillRect(0, 0, 400, 150);
  if (!fg.power) return;
  const vpp = fgVpp(fg), off = fgOffset(fg);
  const l2 = fg.menu === 0 ? `Ampl :${vpp >= 1 ? vpp.toFixed(2) + 'Vpp' : (vpp * 1000).toFixed(0) + 'mVpp'}` : fg.menu === 1 ? 'Function Generator' : `Offs :${off === 0 ? 'Off' : off.toFixed(2) + 'V'} D:${Math.round(fg.duty * 100)}%`;
  const wf = fg.waveform === 'sine' ? 'Sine' : fg.waveform === 'square' ? 'Sqr ' : 'Tri ';
  const lines = ['Scientech 4061', l2, `Freq :${fmtF(fgFreq(fg))}`, `${FG_RANGE_LABEL[fg.rangeIdx].padEnd(4)} ${wf} Off ${fg.atten ? '-' + fg.atten : '0'}dB`];
  c.fillStyle = '#1f2a0c';
  c.font = 'bold 27px "Courier New", monospace';
  lines.forEach((t, i) => c.fillText(t, 14, 32 + i * 34));
}

// ── printed front panels ─────────────────────────────────────
const LEAF = (c: CanvasRenderingContext2D, x: number, y: number, s: number, col: string) => {
  c.fillStyle = col;
  for (const [dx, r] of [[-s * 0.45, -0.5], [0, 0], [s * 0.45, 0.5]] as const) {
    c.save();
    c.translate(x + dx, y);
    c.rotate(r);
    c.beginPath();
    c.ellipse(0, 0, s * 0.2, s * 0.55, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }
};

export function paintPanel(spec: InstSpec): HTMLCanvasElement {
  const [w, h] = spec.size;
  const W = 1024, H = Math.round((1024 * h) / w);
  const cv = mk(W, H), c = cv.getContext('2d')!;
  const P = (u: number, v: number) => [u * W, v * H] as const;
  c.fillStyle = '#ebe7da';
  c.fillRect(0, 0, W, H);
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  if (spec.id === 'scope') {
    // CRT bezel + lower strip
    rr(c, 10, 10, W * 0.5 - 14, H * 0.82, 26, '#d9d5c8', '#bdb8aa');
    rr(c, 28, 26, W * 0.5 - 50, H * 0.78 - 18, 18, '#2b2d2b');
    rr(c, 10, H * 0.85, W * 0.5 - 14, H * 0.13, 8, '#e3dfd2', '#bdb8aa');
    c.fillStyle = '#2b2b2b';
    c.font = 'italic bold 30px Georgia, serif';
    c.fillText('EasyScope', W * 0.34, H * 0.94);
    c.font = '15px Arial';
    c.fillText('TR', W * 0.13, H * 0.95);
    // right panel inset
    rr(c, W * 0.515, 10, W * 0.48, H - 20, 10, '#eeeadf', '#c8c3b6');
    // trigger bracket
    c.strokeStyle = '#d29b1e';
    c.lineWidth = 2;
    line(c, W * 0.86, H * 0.19, W * 0.97, H * 0.19);
    c.fillStyle = '#444';
    c.font = '13px Arial';
    c.fillText('Trigger', W * 0.88, H * 0.225);
    // brand
    LEAF(c, W * 0.628, H * 0.415, 22, '#555');
    c.fillStyle = '#4a4a4a';
    c.font = '20px Arial';
    c.textAlign = 'left';
    c.fillText('Scientech ', W * 0.643, H * 0.43);
    const bw = c.measureText('Scientech ').width;
    c.font = 'italic bold 20px Arial';
    c.fillText('801C', W * 0.643 + bw + 2, H * 0.43);
    c.textAlign = 'center';
    c.font = 'bold 17px Arial';
    c.fillStyle = '#333';
    c.fillText('30MHz 2 Channel', W * 0.705, H * 0.5);
    c.fillText('Oscilloscope', W * 0.705, H * 0.545);
    // LCD yellow frame
    const lcd = spec.controls.find((x) => x.id === 'scope.lcd')!;
    rr(c, (lcd.u - lcd.w! / 2 - 0.008) * W, (lcd.v - lcd.h! / 2 - 0.016) * H, (lcd.w! + 0.016) * W, (lcd.h! + 0.032) * H, 6, '#e8b91c');
    c.fillStyle = '#555';
    c.font = '14px Arial';
    c.fillText('Cal Out ⎍ 0.2Vpp', W * 0.575, H * 0.66);
  } else if (spec.id === 'rps') {
    rr(c, 12, 12, W - 24, H - 24, 22, '#e4e7ea', '#b9c0c6');
    c.fillStyle = '#23384a';
    c.textAlign = 'left';
    c.font = 'bold 30px Arial';
    c.fillText('DC REGULATED POWER SUPPLY', W * 0.05, H * 0.1);
    c.font = '20px Arial';
    c.fillStyle = '#555';
    c.fillText('Dual 0–30 V · floating outputs · 1 A', W * 0.05, H * 0.16);
    c.textAlign = 'center';
    rr(c, W * 0.16, H * 0.16, W * 0.48, H * 0.32, 8, '#2d3238');
    c.strokeStyle = '#9aa3ab';
    c.lineWidth = 2;
    c.strokeRect(W * 0.69, H * 0.36, W * 0.27, H * 0.58);
    c.fillStyle = '#23384a';
    c.font = 'bold 18px Arial';
    c.fillText('OUTPUTS', W * 0.825, H * 0.34);
  } else {
    rr(c, 12, 12, W - 24, H - 24, 26, '#ece8dc', '#c9c4b6');
    LEAF(c, W * 0.29, H * 0.14, 24, '#666');
    c.fillStyle = '#666';
    c.textAlign = 'left';
    c.font = '30px Arial';
    c.fillText('Scientech', W * 0.31, H * 0.165);
    c.font = 'bold 30px Arial';
    c.fillStyle = '#555';
    c.fillText('4061', W * 0.31 + c.measureText('Scientech ').width + 14, H * 0.165);
    c.textAlign = 'center';
    c.fillStyle = '#222';
    c.font = 'bold 19px Arial';
    c.fillText('3MHz Function-Pulse Generator', W * 0.43, H * 0.235);
    c.fillText('with 40MHz Frequency Counter', W * 0.43, H * 0.285);
    const lcd = spec.controls.find((x) => x.id === 'fg.lcd')!;
    rr(c, (lcd.u - lcd.w! / 2 - 0.015) * W, (lcd.v - lcd.h! / 2 - 0.035) * H, (lcd.w! + 0.03) * W, (lcd.h! + 0.07) * H, 6, '#e9b81b');
    c.fillStyle = '#d32';
    c.font = 'bold 28px Arial';
    c.fillText('⚠', W * 0.045, H * 0.42);
    c.fillStyle = '#333';
    c.font = '15px Arial';
    c.fillText('▪On/Off ▪', W * 0.1, H * 0.5);
  }
  // control labels
  for (const k of spec.controls) {
    if (k.kind === 'screen' || !k.label) continue;
    const [x, y] = P(k.u, k.v);
    const big = k.kind === 'bigknob';
    const off = big ? 0.15 : k.kind === 'knob' ? 0.095 : k.kind === 'bnc' ? 0.085 : 0.055;
    if (big && k.color) {
      c.fillStyle = k.color;
      c.fillRect(x - 46, y - off * H - 19, 92, 26);
      c.fillStyle = '#fff';
      c.font = 'bold 17px Arial';
      c.fillText(k.label, x, y - off * H);
      continue;
    }
    c.fillStyle = '#2b2b2b';
    c.font = `${spec.id === 'fg' ? 'bold 18px' : k.kind === 'button' ? 'bold 12.5px' : 'bold 15px'} Arial`;
    if (k.sub && k.kind === 'button' && spec.id === 'scope') {
      c.fillText(k.label, x, y - off * H);
      c.font = '12px Arial';
      c.fillText(k.sub, x, y + off * H + 9);
    } else if (k.sub && (k.kind === 'knob' || k.kind === 'button')) {
      c.fillText(k.label, x, y - off * H - (k.kind === 'knob' ? 18 : 0));
      if (k.kind === 'knob') c.fillText(k.sub, x, y - off * H);
      else {
        c.font = '15px Arial';
        c.fillText(k.sub, x, y + off * H + 18);
      }
    } else {
      c.fillText(k.label, x, y - off * H);
      if (k.sub) {
        c.font = '15px Arial';
        c.fillText(k.sub, x, y + off * H + 16);
      }
    }
  }
  return cv;
}
function rr(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string, stroke?: string) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = fill;
  c.fill();
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = 3;
    c.stroke();
  }
}

export const PANELS = { scope: SCOPE, fg: FG };

// ── multimeter LCD ───────────────────────────────────────────
export function drawDmmLcd(mode: string, r: { value: string; unit: string; beep?: boolean }) {
  const c = dmmLcdCanvas.getContext('2d')!;
  c.fillStyle = mode === 'OFF' ? '#8f9a8a' : '#c3cdb8';
  c.fillRect(0, 0, 320, 130);
  if (mode === 'OFF') return;
  c.fillStyle = 'rgba(0,0,0,0.07)';
  c.font = 'italic bold 78px "Courier New", monospace';
  c.textAlign = 'right';
  c.fillText('8.8.8.8', 300, 92);
  c.fillStyle = '#151a12';
  c.fillText(r.value, 300, 92);
  c.textAlign = 'left';
  c.font = 'bold 22px Arial';
  c.fillText(r.unit, 14, 120);
  c.fillText(mode === 'CONT' ? '·)))' : mode === 'ACV' ? 'AC' : mode === 'DCV' ? 'DC' : 'AUTO', 14, 28);
  if (r.beep) {
    c.fillStyle = '#151a12';
    c.font = 'bold 20px Arial';
    c.fillText('BEEP', 250, 120);
  }
}

// ── bench power supply & ammeter displays ────────────────────
export function drawRpsLcd(r: { on: boolean; a: number; b: number }) {
  const c = rpsLcdCanvas.getContext('2d')!;
  c.fillStyle = '#121416';
  c.fillRect(0, 0, 360, 120);
  if (!r.on) return;
  c.font = 'bold 44px "Courier New", monospace';
  c.textAlign = 'left';
  c.fillStyle = '#ff5a3c';
  c.fillText(r.a.toFixed(1).padStart(4, ' ') + 'V', 18, 72);
  c.fillStyle = '#3cff8a';
  c.fillText(r.b.toFixed(1).padStart(4, ' ') + 'V', 192, 72);
  c.font = 'bold 18px Arial';
  c.fillStyle = '#9aa3ab';
  c.fillText('CH A', 18, 104);
  c.fillText('CH B', 192, 104);
}
export function drawAmLcd(mA: number) {
  const c = amLcdCanvas.getContext('2d')!;
  c.fillStyle = '#c3cdb8';
  c.fillRect(0, 0, 300, 110);
  c.fillStyle = '#151a12';
  c.font = 'italic bold 64px "Courier New", monospace';
  c.textAlign = 'right';
  const v = Math.abs(mA) > 199.9 ? 'OL' : mA.toFixed(Math.abs(mA) < 10 ? 2 : 1);
  c.fillText(v, 230, 78);
  c.font = 'bold 26px Arial';
  c.fillText('mA', 290, 78);
  c.textAlign = 'left';
  c.font = 'bold 16px Arial';
  c.fillText('DC AMMETER 0–200 mA', 12, 102);
}

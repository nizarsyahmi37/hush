"use client";

/*
 * Motion-graphic promo. Every frame is a pure function of time t (seconds);
 * open /promo in a browser to watch it play live. The stage is laid out at
 * 1920x1080 on landscape screens and at 1080x1920 on portrait ones (each scene
 * reads usePortrait()), then scaled to fit the viewport.
 */

import { createContext, useContext, useEffect, useState } from "react";
import { draw } from "@/components/ascii/Enso";

const DURATION = 56;

const Portrait = createContext(false);
const usePortrait = () => useContext(Portrait);

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const back = (x: number) => {
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};
const rnd = (i: number) => {
  const s = Math.sin(i * 12.9898) * 43758.5453;
  return s - Math.floor(s);
};
const lerp = (a: number, b: number, x: number) => a + (b - a) * x;
const typed = (s: string, x: number) => s.slice(0, Math.round(s.length * clamp(x)));

const C = {
  fern: "#62ab37",
  khaki: "#393424",
  ivory: "#f6f7eb",
  cream: "#fdfdf6",
  leaf: "#3a7a1c",
  sprout: "#dcebc9",
  moss: "#6b6650",
  reed: "#d8d8c4",
  coral: "#e8835f",
  rust: "#b0442a",
  sun: "#f3c64b",
};

/** Scene visibility: fade + lift in, fade out. */
function vis(t: number, a: number, b: number) {
  const i = easeOut(seg(t, a, a + 0.5));
  const o = 1 - seg(t, b - 0.45, b);
  return { opacity: Math.min(i, o), transform: `translateY(${(1 - i) * 30}px)`, display: t < a - 0.01 || t > b + 0.01 ? "none" : "block" } as const;
}

function Key({ children, bg = C.fern, size = 34, style }: { children: React.ReactNode; bg?: string; size?: number; style?: React.CSSProperties }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        background: bg,
        border: `4px solid ${C.khaki}`,
        borderRadius: 22,
        boxShadow: `0 10px 0 ${C.khaki}`,
        padding: `${size * 0.45}px ${size * 0.9}px`,
        fontSize: size,
        fontWeight: 800,
        fontStretch: "112.5%",
        color: C.khaki,
        whiteSpace: "nowrap",
        ...style,
      }}
    >
      {children}
    </span>
  );
}

const H1: React.CSSProperties = { fontSize: 76, fontWeight: 800, fontStretch: "112.5%", lineHeight: 1.08, letterSpacing: "-0.01em" };
const CAP: React.CSSProperties = { fontSize: 34, color: C.moss, lineHeight: 1.4 };

/* ───────────── 1. title ───────────── */
function Title({ t }: { t: number }) {
  const P = usePortrait();
  const drop = back(seg(t, 0.1, 0.9));
  return (
    <div style={{ ...vis(t, 0, 5.2), position: "absolute", inset: 0 }}>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", padding: P ? "0 70px" : 0 }}>
        <div style={{ transform: `translateY(${(1 - drop) * -420}px) rotate(${(1 - drop) * -12}deg)` }}>
          <Key size={70} style={{ borderRadius: 34, padding: "28px 44px" }}>hush<span style={{ color: C.ivory }}>.</span></Key>
        </div>
        <div style={{ marginTop: 60, opacity: seg(t, 1.0, 1.4) }}>
          <span style={{ background: C.sun, border: `4px solid ${C.khaki}`, borderRadius: 999, padding: "6px 26px", fontSize: 30, fontWeight: 700 }}>paper trading, free</span>
        </div>
        <h1 style={{ ...H1, fontSize: P ? 84 : 92, marginTop: 44, maxWidth: P ? 940 : 1400, minHeight: P ? 380 : 210 }}>
          {typed("Learn to trade stocks with pretend money.", seg(t, 1.5, 3.4))}
          <span style={{ opacity: Math.floor(t * 2.4) % 2 ? 0 : 1, color: C.leaf }}>_</span>
        </h1>
      </div>
    </div>
  );
}

/* ───────────── 2. the problem ───────────── */
function Problem({ t }: { t: number }) {
  const P = usePortrait();
  const you = easeOut(seg(t, 6.4, 7.0));
  const bot = easeOut(seg(t, 7.8, 8.4));
  const jump = easeInOut(seg(t, 8.9, 9.6));
  const price = lerp(251.15, 252.4, easeOut(seg(t, 9.6, 10.4)));
  const row = (label: string, side: string, px: string, color: string, style: React.CSSProperties) => (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        height: 96,
        display: "flex",
        alignItems: "center",
        gap: 40,
        padding: "0 36px",
        border: `4px solid ${C.khaki}`,
        borderRadius: 20,
        background: C.cream,
        boxShadow: `0 8px 0 ${C.khaki}`,
        fontSize: 40,
        fontWeight: 700,
        ...style,
      }}
    >
      <span style={{ width: P ? 260 : 300, color, whiteSpace: "nowrap" }}>{label}</span>
      <span>{side}</span>
      <span style={{ marginLeft: "auto" }}>{px}</span>
    </div>
  );
  return (
    <div style={{ ...vis(t, 5.2, 13.2), position: "absolute", inset: 0, padding: P ? "300px 70px" : "110px 160px" }}>
      <p style={{ ...CAP, fontSize: 32 }}>Today, on a public order book...</p>
      <h2 style={{ ...H1, marginTop: 14 }}>everyone can see your order coming.</h2>
      <div style={{ position: "absolute", left: P ? 70 : 160, top: P ? 780 : 430, width: P ? 940 : 900, height: 400 }}>
        {row("bot (o)(o)", "BUY 2", "$252.01", C.rust, { top: lerp(240, 0, jump), opacity: bot, transform: `translateX(${(1 - bot) * 120}px)`, zIndex: 2, background: "#fbe3da" })}
        {row("you", "BUY 2", "$252.00", C.leaf, { top: lerp(0, 130, jump), opacity: you, transform: `translateX(${(1 - you) * -120}px)` })}
      </div>
      <div style={{ position: "absolute", left: P ? 70 : 1180, top: P ? 1260 : 430, width: P ? 940 : 580, opacity: seg(t, 9.4, 9.9) }}>
        <p style={CAP}>price you end up paying</p>
        <p style={{ fontSize: 120, fontWeight: 800, fontStretch: "112.5%", color: C.rust, lineHeight: 1.1 }}>${price.toFixed(2)}</p>
        <p style={{ ...CAP, color: C.rust, fontWeight: 700, opacity: seg(t, 10.4, 10.9) }}>Bots jump ahead of you. You pay more.</p>
      </div>
    </div>
  );
}

/* ───────────── 3. the idea ───────────── */
function Idea({ t }: { t: number }) {
  const P = usePortrait();
  const lt = t - 13.2;
  const chips = [
    { label: "you: buy 2", y: P ? 530 : 360, d: 0.6 },
    { label: "others: sell 3", y: P ? 635 : 490, d: 0.9 },
    { label: "bot: sell 1", y: P ? 740 : 620, d: 1.2 },
  ];
  const into = (d: number) => easeInOut(seg(lt, d + 0.6, d + 1.6));
  const hatch = Array.from({ length: 8 }, (_, i) => "#%="[Math.floor(rnd(i * 7 + Math.floor(t * 8)) * 3)]).join("");
  const spin = lt > 2.2 ? (lt - 2.2) % 1 : 0;
  const matched = seg(lt, 6.2, 6.6);
  return (
    <div style={{ ...vis(t, 13.2, 24.4), position: "absolute", inset: 0, padding: P ? "150px 70px" : "110px 160px" }}>
      <p style={{ ...CAP, fontSize: 32 }}>On Hush...</p>
      <h2 style={{ ...H1, marginTop: 14 }}>every order stays hidden until the match.</h2>
      {chips.map((c, i) => {
        const k = into(c.d);
        const show = easeOut(seg(lt, c.d, c.d + 0.4));
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: lerp(P ? 70 : 160, P ? 450 : 720, k),
              top: lerp(c.y, P ? 920 : 450, k),
              opacity: show * (1 - seg(k, 0.85, 1)),
              transform: `scale(${lerp(1, 0.5, k)})`,
              transformOrigin: "left center",
              background: i === 0 ? C.fern : C.cream,
              border: `4px solid ${C.khaki}`,
              borderRadius: 18,
              boxShadow: `0 7px 0 ${C.khaki}`,
              padding: "16px 28px",
              fontSize: 36,
              fontWeight: 700,
              whiteSpace: "nowrap",
            }}
          >
            {c.label}
          </div>
        );
      })}
      <div style={{ position: "absolute", left: P ? 140 : 620, top: P ? 870 : 400, width: P ? 800 : 600, opacity: seg(lt, 0.3, 0.8), textAlign: "center" }}>
        <div style={{ border: `5px solid ${C.khaki}`, borderRadius: 26, background: C.khaki, color: C.fern, padding: "40px 20px", fontSize: 56, fontWeight: 800, letterSpacing: "0.12em", whiteSpace: "nowrap", boxShadow: `0 10px 0 ${C.moss}` }}>
          [ {hatch} ]
        </div>
        <p style={{ ...CAP, fontSize: 28, marginTop: 26 }}>sealed in a MagicBlock private rollup, inside secure hardware</p>
      </div>
      <div style={{ position: "absolute", left: P ? 280 : 1260, top: P ? 1190 : 330, width: 520, textAlign: "center", opacity: seg(lt, 1.6, 2.2) }}>
        <div style={{ position: "relative", display: "inline-block" }}>
          <pre style={{ margin: 0, fontSize: P ? 22 : 25, lineHeight: 1.05, color: C.leaf, fontWeight: 700 }}>{draw(lt > 2.2 && matched < 1 ? 0.04 + 0.96 * spin : 1, matched > 0 ? 1 - seg(lt, 6.6, 7.4) : 0)}</pre>
          <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <span style={{ fontSize: lerp(30, 64, back(matched)), fontWeight: 800, fontStretch: "112.5%", opacity: matched || 0.0001 }}>$250.76</span>
          </div>
        </div>
        <p style={{ ...CAP, fontSize: 28, marginTop: P ? 12 : 20 }}>a one-second timer</p>
      </div>
      <div style={{ position: "absolute", left: P ? 70 : 160, bottom: P ? 80 : 110, right: P ? 70 : 160, opacity: seg(lt, 6.6, 7.1) }}>
        <p style={{ fontSize: P ? 40 : 44, fontWeight: 700 }}>Once a second, every order meets at one price.</p>
        <p style={{ ...CAP, fontSize: P ? 30 : 34, marginTop: 8, opacity: seg(lt, 8, 8.5) }}>Everyone matched pays the same. Better than your price? You keep the difference.</p>
      </div>
    </div>
  );
}

/* ───────────── 4. the product ───────────── */
const CHART = Array.from({ length: 34 }, (_, i) => 12.38 + Math.sin(i * 0.5) * 0.045 + i * 0.003 + (rnd(i) - 0.5) * 0.035);
function Product({ t }: { t: number }) {
  const P = usePortrait();
  const lt = t - 24.4;
  const W = P ? 860 : 900, Hh = 280;
  const lo = Math.min(...CHART) - 0.02, hi = Math.max(...CHART) + 0.02;
  const pts = CHART.map((p, i) => [(i / (CHART.length - 1)) * W, Hh - ((p - lo) / (hi - lo)) * Hh] as const);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
  const drawn = easeInOut(seg(lt, 0.6, 2.6));
  const press = seg(lt, 6.0, 6.15) - seg(lt, 6.25, 6.4);
  const placed = lt > 6.3;
  const filled = lt > 8.0;
  const toast = back(seg(lt, 8.0, 8.5)) * (1 - seg(lt, 11.0, 11.4));
  // Where the order panel sits; the cursor aims at its button.
  const op = P ? { left: 70, top: 1040, width: 940, height: 640 } : { left: 1170, top: 200, width: 640, height: 690 };
  const cm = easeInOut(seg(lt, 4.6, 5.8));
  const cursor = { x: lerp(op.left + 330, op.left + 320, cm), y: lerp(op.top + 800, op.top + 612, cm) };
  const value = 2625.02 + (filled ? 0.48 * easeOut(seg(lt, 8.2, 9.2)) : 0);
  const hatch = Array.from({ length: 6 }, (_, i) => "#%="[Math.floor(rnd(i * 5 + Math.floor(t * 8)) * 3)]).join("");
  const panel: React.CSSProperties = { background: C.cream, border: `4px solid ${C.khaki}`, borderRadius: 26, boxShadow: `0 10px 0 ${C.khaki}` };
  return (
    <div style={{ ...vis(t, 24.4, 36.4), position: "absolute", inset: 0, padding: P ? "130px 70px" : "70px 110px" }}>
      <h2 style={{ ...H1, fontSize: 60 }}>Real prices. Hidden orders.</h2>
      <div style={{ ...panel, position: "absolute", left: P ? 70 : 110, top: P ? 330 : 200, width: P ? 940 : 1000, height: P ? 660 : 690, padding: 40, opacity: seg(lt, 0.2, 0.6) }}>
        <p style={{ display: "flex", gap: 18, alignItems: "center", fontSize: 32 }}>
          <b style={{ fontStretch: "112.5%", fontWeight: 800 }}>F</b>
          <span style={{ color: C.moss }}>Ford</span>
          <span style={{ background: C.sun, border: `3px solid ${C.khaki}`, borderRadius: 999, padding: "0 14px", fontSize: 20, fontWeight: 700 }}>test token</span>
        </p>
        <p style={{ fontSize: 96, fontWeight: 800, fontStretch: "112.5%", lineHeight: 1.1 }}>${filled ? "12.48" : "12.53"}</p>
        <p style={{ fontSize: 28, color: C.leaf, fontWeight: 700 }}>▲ +0.08 (+0.64%)</p>
        <p style={{ fontSize: 24, color: C.moss, marginTop: 4 }}>follows real Ford: $12.50, US market closed. Here it keeps trading.</p>
        <svg width={W} height={Hh + 20} style={{ marginTop: 26, overflow: "visible" }}>
          {[0, 0.33, 0.66, 1].map((f) => (
            <line key={f} x1={0} x2={W} y1={f * Hh} y2={f * Hh} stroke={C.reed} strokeDasharray="6 9" strokeWidth={2} />
          ))}
          <path d={d} fill="none" stroke={C.leaf} strokeWidth={6} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={3000} strokeDashoffset={3000 * (1 - drawn)} />
          {drawn > 0.98 && <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r={9 + Math.sin(t * 6) * 3} fill={C.leaf} />}
        </svg>
      </div>
      <div style={{ ...panel, position: "absolute", ...op, padding: 30, opacity: seg(lt, 1.0, 1.4), transform: `translateX(${(1 - easeOut(seg(lt, 1.0, 1.6))) * 80}px)` }}>
        <div style={{ display: "flex", gap: 22 }}>
          <span style={{ flex: 1, textAlign: "center", padding: "22px 0", fontSize: 36, fontWeight: 800, background: C.fern, border: `4px solid ${C.khaki}`, borderRadius: 18, boxShadow: `0 3px 0 ${C.khaki}`, transform: "translateY(5px)" }}>buy</span>
          <span style={{ flex: 1, textAlign: "center", padding: "22px 0", fontSize: 36, fontWeight: 800, background: C.cream, border: `4px solid ${C.khaki}`, borderRadius: 18, boxShadow: `0 8px 0 ${C.khaki}` }}>sell</span>
        </div>
        <p style={{ marginTop: 24, fontSize: 24, color: C.moss }}>how many shares</p>
        <p style={{ fontSize: 44, fontWeight: 700 }}>{lt > 2.2 ? "2" : "1"}</p>
        <p style={{ marginTop: 8, fontSize: 24, color: C.moss }}>your price: the most you&apos;ll pay</p>
        <p style={{ fontSize: 44, fontWeight: 700 }}>${typed("12.60", seg(lt, 2.6, 3.4)) || "_"}</p>
        <p style={{ marginTop: 14, fontSize: 25, border: `3px dashed ${C.reed}`, borderRadius: 16, padding: "12px 18px", background: C.ivory, minHeight: 84 }}>
          {typed("Buy 2 F at $12.60 or less. Hidden until the next match.", seg(lt, 3.4, 4.6))}
        </p>
        <div style={{ marginTop: 26 }}>
          <Key size={30} style={{ transform: `translateY(${press * 10}px)`, boxShadow: `0 ${10 - press * 10}px 0 ${C.khaki}` }}>
            {placed ? (filled ? "place buy order" : "placing...") : "place buy order"}
          </Key>
        </div>
      </div>
      {placed && !filled && (
        <div style={{ position: "absolute", left: op.left, top: op.top + op.height + 45, right: P ? 70 : undefined, fontSize: 26, color: C.moss }}>
          <b style={{ color: C.leaf }}>buy</b> 2 at $12.60 <span style={{ color: C.khaki }}>{hatch}</span> hidden, waiting for the next match
        </div>
      )}
      {filled && (
        <div style={{ position: "absolute", left: P ? 70 : 110, top: P ? op.top + op.height + 45 : 935, right: P ? 70 : undefined, fontSize: 30 }}>
          Practice account value <b style={{ fontStretch: "112.5%", fontWeight: 800 }}>${value.toFixed(2)}</b> <span style={{ color: C.leaf, fontWeight: 700 }}>▲ +$0.24 better than your price</span>
        </div>
      )}
      {toast > 0.001 && (
        <div style={{ position: "absolute", left: P ? 140 : 560, top: P ? 820 : 400, width: 800, transform: `scale(${toast})`, transformOrigin: "center center", zIndex: 5 }}>
          <div style={{ position: "relative", background: C.fern, border: `4px solid ${C.khaki}`, borderRadius: 24, boxShadow: `0 8px 0 ${C.khaki}`, padding: "30px 40px", textAlign: "center" }}>
            {Array.from({ length: 26 }, (_, i) => {
              const a = (i / 26) * Math.PI * 2 + rnd(i) * 0.4;
              const r = 260 * (0.5 + rnd(i + 40) * 0.6) * easeOut(seg(lt, 8.0, 9.2));
              return (
                <span key={i} style={{ position: "absolute", left: "50%", top: "50%", fontSize: 34, fontWeight: 800, color: [C.sun, C.coral, C.khaki, C.leaf][i % 4], transform: `translate(${Math.cos(a) * r}px, ${Math.sin(a) * r * 0.7 - 40 * seg(lt, 8, 9)}px)`, opacity: 1 - seg(lt, 9.0, 9.8) }}>
                  {"*+o$#%"[i % 6]}
                </span>
              );
            })}
            <p style={{ fontSize: 44, fontWeight: 800, fontStretch: "112.5%" }}>Bought 2 at $12.48!</p>
            <p style={{ fontSize: 30, marginTop: 6 }}>Matched below your $12.60. <b>+21 XP</b></p>
          </div>
        </div>
      )}
      {lt > 4.4 && lt < 7.4 && (
        <svg width={44} height={56} style={{ position: "absolute", left: cursor.x, top: cursor.y, opacity: 1 - seg(lt, 6.9, 7.4) }} viewBox="0 0 22 28">
          <path d="M2 2 L2 22 L7 17 L11 26 L14 25 L10 16 L17 16 Z" fill={C.ivory} stroke={C.khaki} strokeWidth={2} strokeLinejoin="round" />
        </svg>
      )}
    </div>
  );
}

/* ───────────── 5. the game ───────────── */
const RANKS = ["Intern", "Analyst", "Associate", "Trader", "Senior Trader", "Portfolio Manager", "Partner", "Market Legend"];
const BADGES = [["[#]", "First order"], ["(+)", "First match"], ["<$>", "Bargain"], ["<->", "Both sides"], ["(x)", "Change of heart"], [">>>", "Hot streak"], ["|5|", "High five"], ["/^\\", "Buy low, sell high"]];
function Game({ t }: { t: number }) {
  const P = usePortrait();
  const lt = t - 36.4;
  const climb = Math.floor(clamp(lt - 0.8, 0, 3.6) / 0.45);
  return (
    <div style={{ ...vis(t, 36.4, 44), position: "absolute", inset: 0, padding: P ? "260px 70px" : "90px 160px" }}>
      <h2 style={H1}>Trade to get promoted.</h2>
      <p style={{ ...CAP, marginTop: 10 }}>Earn XP for every order, every match, and every cent you save.</p>
      <div style={{ display: "flex", flexWrap: P ? "wrap" : "nowrap", alignItems: "flex-end", columnGap: P ? 20 : 22, rowGap: 40, marginTop: P ? 60 : 70, height: P ? undefined : 330 }}>
        {RANKS.map((r, i) => {
          const g = back(seg(lt, 0.4 + i * 0.12, 0.9 + i * 0.12));
          const on = i <= climb;
          return (
            <div key={r} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14, width: P ? 220 : 180 }}>
              <div style={{ width: P ? 180 : 150, height: (P ? 60 + (i % 4) * 40 + Math.floor(i / 4) * 20 : 80 + i * 30) * g, background: on ? C.fern : C.sprout, border: `4px solid ${C.khaki}`, borderRadius: 18, boxShadow: on && i === climb ? `0 8px 0 ${C.khaki}` : "none", transform: on && i === climb ? "translateY(-8px)" : "none" }} />
              <span style={{ fontSize: 22, fontWeight: 700, textAlign: "center", lineHeight: 1.2, opacity: g }}>{r}</span>
            </div>
          );
        })}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 20, marginTop: P ? 80 : 70 }}>
        {BADGES.map(([g, n], i) => {
          const p = back(seg(lt, 3.6 + i * 0.25, 4.0 + i * 0.25));
          return (
            <div key={n} style={{ transform: `scale(${p})`, opacity: clamp(p), background: C.sprout, border: `4px solid ${C.khaki}`, borderRadius: 18, boxShadow: `0 6px 0 ${C.khaki}`, padding: "14px 24px", fontSize: 26, fontWeight: 700 }}>
              <span style={{ color: C.leaf, fontWeight: 800, marginRight: 14 }}>{g}</span>
              {n}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ───────────── 6. the tech ───────────── */
const TECH = [
  ["Private Ephemeral Rollup", "orders live inside a secure enclave (TEE)"],
  ["Permission groups", "only you can read your account"],
  ["Hydra crank", "runs the match once a second"],
  ["Session keys", "one approval, then an hour with no popups"],
  ["Commit to Solana", "money settles back to your own token accounts"],
];
function Tech({ t }: { t: number }) {
  const P = usePortrait();
  const lt = t - 44;
  return (
    <div style={{ ...vis(t, 44, 51), position: "absolute", inset: 0, padding: P ? "200px 70px" : "90px 160px" }}>
      <p style={{ ...CAP, fontSize: 32 }}>Under the hood</p>
      <h2 style={{ ...H1, marginTop: 10 }}>Built on MagicBlock, on Solana.</h2>
      <div style={{ marginTop: 60, display: "grid", gap: 26 }}>
        {TECH.map(([a, b], i) => {
          const p = easeOut(seg(lt, 0.7 + i * 0.35, 1.2 + i * 0.35));
          return (
            <div key={a} style={{ display: "flex", flexDirection: P ? "column" : "row", alignItems: P ? "flex-start" : "center", gap: P ? 18 : 36, marginBottom: P ? 24 : 0, opacity: p, transform: `translateX(${(1 - p) * -80}px)` }}>
              <Key size={30} bg={i % 2 ? C.cream : C.fern} style={{ width: P ? 940 : 600, boxShadow: `0 8px 0 ${C.khaki}` }}>{a}</Key>
              <span style={{ fontSize: P ? 30 : 34 }}>{b}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ───────────── 7. call to action ───────────── */
function Cta({ t }: { t: number }) {
  const P = usePortrait();
  const lt = t - 51;
  const pop = back(seg(lt, 0.4, 1.0));
  return (
    <div style={{ ...vis(t, 51, DURATION + 1), position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", padding: P ? "0 70px" : 0 }}>
      <Key size={56} style={{ borderRadius: 30 }}>hush<span style={{ color: C.ivory }}>.</span></Key>
      <h2 style={{ ...H1, fontSize: 84, marginTop: 50 }}>Try it free.</h2>
      <div style={{ marginTop: 50, transform: `scale(${pop})` }}>
        <Key size={P ? 28 : 40} bg={C.sun}>hush-magicblock.vercel.app</Key>
      </div>
      <p style={{ ...CAP, marginTop: 60, opacity: seg(lt, 1.2, 1.7) }}>Solana devnet. Test tokens priced like real stocks, not real shares. Practice bots are labelled.</p>
    </div>
  );
}

/** A thin progress bar and a ticker, the same as the site's. */
function Frame({ t }: { t: number }) {
  const items = [["TSLA", "391.54", "-0.45%", false], ["NVDA", "141.44", "+0.16%", true], ["AAPL", "342.01", "+0.38%", true], ["F", "12.48", "-0.16%", false]] as const;
  const row = [...items, ...items, ...items, ...items];
  return (
    <>
      <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: 58, background: C.khaki, color: C.ivory, overflow: "hidden", fontSize: 24, display: "flex", alignItems: "center" }}>
        <div style={{ display: "flex", gap: 70, whiteSpace: "nowrap", transform: `translateX(${-((t * 70) % 1300)}px)`, paddingLeft: 40 }}>
          {row.map(([s, p, c, up], i) => (
            <span key={i}>
              <b>{s}</b> ${p} <span style={{ color: up ? C.fern : C.coral }}>{up ? "▲" : "▼"} {c}</span>
            </span>
          ))}
        </div>
      </div>
      <div style={{ position: "absolute", left: 0, bottom: 0, height: 8, width: `${(t / DURATION) * 100}%`, background: C.fern }} />
    </>
  );
}

export default function Promo() {
  const [t, setT] = useState(0);
  useEffect(() => {
    const start = performance.now();
    let raf = 0;
    const loop = () => {
      setT(((performance.now() - start) / 1000) % DURATION);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Landscape viewports get a 1920x1080 stage, portrait ones 1080x1920; either is scaled to fit, centred.
  const [fit, setFit] = useState<{ s: number; x: number; y: number; portrait: boolean } | null>(null);
  useEffect(() => {
    const resize = () => {
      const w = window.innerWidth, h = window.innerHeight;
      const portrait = w < h;
      const [sw, sh] = portrait ? [1080, 1920] : [1920, 1080];
      const s = Math.min(w / sw, h / sh);
      setFit({ s, x: (w - sw * s) / 2, y: (h - sh * s) / 2, portrait });
    };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);

  return (
    <Portrait.Provider value={!!fit?.portrait}>
    <div style={{ position: "fixed", inset: 0, background: C.ivory, overflow: "hidden", zIndex: 100 }}>
      <div style={{ position: "absolute", left: 0, top: 0, width: fit?.portrait ? 1080 : 1920, height: fit?.portrait ? 1920 : 1080, color: C.khaki, transformOrigin: "0 0", transform: fit ? `translate(${fit.x}px, ${fit.y}px) scale(${fit.s})` : undefined, visibility: fit ? "visible" : "hidden" }} className="font-mono" id="stage">
        <Frame t={t} />
        <Title t={t} />
        <Problem t={t} />
        <Idea t={t} />
        <Product t={t} />
        <Game t={t} />
        <Tech t={t} />
        <Cta t={t} />
      </div>
    </div>
    </Portrait.Provider>
  );
}

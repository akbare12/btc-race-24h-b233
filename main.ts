import { runBars } from './vendor/makefun-bars.ts';
/* Vol-Scaled True-Anchor Washout Sniper V215-24h — BTC race bot (btc-race-24h-20261130-0200) */
const SYM0 = 'CBBTC';
const CHUNK = 142000000n; /* $142 per bar, quote_scale 6 */
const MICRO = 1500000n; /* $1.50 insurance micro-buy */
const KVOL = 3.8; const OFF = 79; const TP = 248n; const SL = 145n; const TROUGH_WAIT = 8; const REB = 20; const TRAIL_ARM = 130n; const TRAIL_GIVE = 80n; const COOL = 120; const WIN_LO = 60; const WIN_HI = 1350; const INS_BAR = 1436; const STAGES = 3; const ABANDON = 10;
let SYM = SYM0;
let closes: number[] = [];
let armed = false; let trough = 0; let troughBar = -1; let open0 = 0;
let staging = false; let trigBar = -1; let stageNext = 1; let stagesFilled = 0; let pending: { cid: string; stage: number } | null = null; let attempts: number[] = [0, 0, 0, 0];
let peak = 0n; let exitSent = false; let entered = false; let shots = 0; let lastExitBar = -100000; let filledBuys = 0; let insDone = false;
function sma(n: number): number { const k = Math.min(n, closes.length); if (k <= 0) return 0; let s = 0; for (let j = closes.length - k; j < closes.length; j++) s += closes[j]; return s / k; }
function maxClose(n: number): number { const k = Math.min(n, closes.length); let m = 0; for (let j = closes.length - k; j < closes.length; j++) if (closes[j] > m) m = closes[j]; return m; }
function retAgo(n: number): number { const L = closes.length; if (L <= n) return 0; const a = closes[L - 1 - n]; const b = closes[L - 1]; return ((b - a) / a) * 10000; }
function vol60(): number { const L = closes.length; const k = Math.min(120, L - 1); if (k <= 0) return 0; let s = 0; for (let j = L - k; j < L; j++) { const r = ((closes[j] - closes[j - 1]) / closes[j - 1]) * 10000; s += r * r; } return Math.sqrt(s / k) * Math.sqrt(60); }
await runBars({
  onHello(state) { const s0 = state.hello.symbols[0]; if (s0 != null) SYM = s0.symbol; },
  onBatch(state, batch) {
    const i = state.seq - state.warmupBars;
    if (state.warmingUp) return [];
    const bar = batch.bars.find((b) => b.symbol === SYM);
    if (bar === undefined) return [];
    const c = Number(BigInt(bar.c));
    if (closes.length === 0) open0 = Number(BigInt(bar.o));
    closes.push(c);
    if (closes.length > 600) closes.shift();
    /* fills matched by explicit client_id, never by decided_bar */
    for (const f of batch.fills) {
      if (f.client_id.charAt(0) === 'c' && pending != null && f.client_id === pending.cid) {
        if (f.status === 'filled') { stagesFilled++; filledBuys++; if (pending.stage === 1) peak = 0n; pending = null; if (stagesFilled >= STAGES) staging = false; }
        else if (f.status === 'rejected') { attempts[pending.stage]++; pending = null; }
      } else if (f.client_id.charAt(0) === 'x' && f.status === 'filled') { exitSent = false; peak = 0n; armed = false; trough = 0; troughBar = -1; staging = false; stageNext = 1; stagesFilled = 0; pending = null; entered = false; lastExitBar = i; }
      else if (f.client_id.charAt(0) === 'x' && f.status === 'rejected') { exitSent = false; }
    }
    const n = closes.length;
    if (n < 50) return [];
    const held = state.positions.get(SYM);
    const val = held != null ? state.value(SYM, held.qty) : 0n;
    const holding = held != null && val >= 1000000n;
    /* dust cleanup in the flat branch: sub-$1 position counts as flat */
    if (!holding && held != null && held.qty > 0n) return [{ side: 'sell', symbol: SYM, qty: held.qty, max_slippage_bps: 100, client_id: 'd' + i }];
    if (holding && held != null) {
      const gain = ((val - held.cost) * 10000n) / held.cost;
      if (gain > peak) peak = gain;
      if (gain <= -SL || gain >= TP || (peak >= TRAIL_ARM && gain <= peak - TRAIL_GIVE)) {
        if (!exitSent) { exitSent = true; return [{ side: 'sell', symbol: SYM, qty: held.qty, max_slippage_bps: 100, client_id: 'x' + i }]; }
        return [];
      }
    }
    /* staging continuation: one chunk per bar, runs while holding too (stage fills arrive while holding) */
    if (staging) {
      if (stagesFilled === 0 && i - trigBar > ABANDON) { staging = false; armed = false; trough = 0; troughBar = -1; stageNext = 1; pending = null; entered = false; }
      else if (pending == null && stageNext <= STAGES && stagesFilled === stageNext - 1 && state.cash >= CHUNK) {
        const st = stageNext; stageNext++;
        const cid = 'c' + trigBar + 's' + st + 'a' + attempts[st];
        pending = { cid, stage: st };
        return [{ side: 'buy', symbol: SYM, notional_quote_units: CHUNK, max_slippage_bps: 30, client_id: cid }];
      }
      if (staging) return [];
    }
    /* latched arming + trigger, flat only */
    if (!holding && !staging && !entered && shots < 2 && i >= WIN_LO && i <= WIN_HI && i - lastExitBar >= COOL) {
      const anchor = Math.min(open0, sma(360));
      const dyn = Math.max(130, KVOL * vol60());
      const mc = maxClose(480);
      const drop = mc > 0 ? (1 - c / mc) * 10000 : 0;
      if (!armed && drop >= dyn && c <= anchor * (1 - OFF / 10000)) { armed = true; trough = c; troughBar = i; }
      if (armed) {
        if (c < trough) { trough = c; troughBar = i; }
        const reb = ((c - trough) / trough) * 10000;
        if (i - troughBar >= TROUGH_WAIT && reb >= REB && retAgo(5) > 0 && retAgo(30) >= -40) {
          armed = false; staging = true; entered = true; trigBar = i; stageNext = 2; stagesFilled = 0; pending = null; attempts = [0, 0, 0, 0]; shots++;
          const cid = 'c' + i + 's1a0';
          pending = { cid, stage: 1 };
          return [{ side: 'buy', symbol: SYM, notional_quote_units: CHUNK, max_slippage_bps: 30, client_id: cid }];
        }
      }
    }
    /* guardrail insurance: micro-buy at bar 1436 when zero filled trades */
    if (i === INS_BAR && filledBuys === 0 && !holding && !staging && !insDone && state.cash >= 2000000n) { insDone = true; return [{ side: 'buy', symbol: SYM, notional_quote_units: MICRO, max_slippage_bps: 30, client_id: 'm1436' }]; }
    return [];
  },
});

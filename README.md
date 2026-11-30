# Vol-Scaled True-Anchor Washout Sniper V215-24h — BTC race bot (btc-race-24h-20261130-0200)

Vol-scaled true-anchor washout sniper for the 24h BTC race. Arms only on a deep washout
(drop vs 480-bar max close at least max(130 bps, 3.8 x vol60)), latches the arming until the
trigger fires, then stages in 3 chunks of $142 per bar. Exits on hard stop -145 bps,
take-profit +248 bps, or trailing stop (arms at +130, exits on 80 bps giveback).

Grade-local: +$6.193953 net PnL, 4 trades, win rate 100%, max drawdown 0.39%,
0 rejected, fee $0.343347, guardrails met, L1 regrade reproduced byte for byte.

# Range Porter

[Open the replay](https://range-porter.ardent-auk-4840.chatgpt.site) · [Calculation engine](dist/math.mjs) · [Tests](tests/math.test.mjs) · [Recorded cases](dist/week.json)

**How much would a Solana liquidity position have had to earn to match holding exactly the same assets?**

A candle can leave a range, return and hide the trip in its closing price. A token position can also end up holding only the falling asset. Range Porter reconstructs both effects using observed pool prices, separates inventory changes from valuation and computes the fees needed to break even. Real fees are an explicit user assumption.

![SOL historical range with marked reference and held capital comparison](docs/range.jpg)

## Try the example

1. Start with SOL/USDC and seven days. Use **First touch** to inspect hour 32. The first close outside is much later, at hour 87. Arrow keys or a pointer inspect individual points. The fee panel stays anchored to the end of the selected window.
2. Open **See inventory changes**. Look at the USDC balance at the end. Enter 12 USDC as a hypothetical fee total. The narrow position still trails holding.
3. Choose **Use prior 21 days** to change the half-width. This comparison uses only data before the displayed week. Change the asset to JUP, reset costs, try the 3D window and use the arrows to move it a day at a time.
4. **Export CSV** includes a visible text fallback. Each row explains one instant, including opening inventory. Portfolio fee income appears only at the end. **Refresh** reads updated public sources for the selected token. It keeps the preceding case visible on any failure.

## Setup

Node 20 or newer, no dependencies or build step. [The example configuration](.env.example) documents an optional port override. No API key, wallet or personal information required.

```bash
git clone https://github.com/dmulizhihui/range-porter.git
cd range-porter
npm test
npm start
# Open http://127.0.0.1:52148
```

A local command uses the same formulas and case file.

```bash
node scenario.mjs SOL
node scenario.mjs SOL --calibrated fees=12
node scenario.mjs JUP hours=72 offset=72 --csv > replay.csv
node scenario.mjs SOL --live width=3.2 slippage=8 flat=2
```

The default uses the recorded data. With `--live`, the program makes four public GET requests. Use `--help` for all options. Slippage is a single round-trip assumption in basis points applied to starting capital. Flat cost and assumed fee income are in USDC.

## How CoinGecko API is used

[Powered by Coingecko API](https://www.coingecko.com/en/api). Each market uses two [historical market charts](https://docs.coingecko.com/reference/coins-id-market-chart). The asset USD price divided by USDC USD is the common mark, matched by exact UTC hour. This preserves a changing USDC exchange rate. The market cross drives both the prior-period width calculation and the final valuation of each portfolio. Stale references, missing timestamps and repeated rows fail validation. The latest shared completed hour is the cutoff. A reference is an observation and can differ from a synchronized executable quote.

**Prior comparison.** Split the preceding 504 hours into consecutive blocks of 24, 72 or 168 hours. For each block, measure the largest absolute hourly move from its opening mark. The illustrative width is the nearest-rank 80th percentile rounded up to a tenth of a percentage point. Only three full weekly blocks fit. The weekly width therefore uses the largest of three observations, an especially noisy estimate. No price from inside the evaluation week sets a prior width.

## How Solana is used

[On-chain data provided by GeckoTerminal](https://www.geckoterminal.com/). Two live Solana Orca pools are checked against their addresses, DEX, base mint, quote mint and direction. The program reads pool [OHLCV](https://docs.coingecko.com/reference/pool-ohlcv-contract-address) in USDC per base token, never assumes a USD peg, and aligns each candle by its **end** time.

- [SOL / USDC](https://www.geckoterminal.com/solana/pools/Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE) uses wrapped SOL for inventory and the SOL market series for valuation.
- [JUP / USDC](https://www.geckoterminal.com/solana/pools/4Ui9QdDNuUaAGqCPcDSp191QrixLzQiLxJ1Gnqvz3szP) uses Jupiter and USDC.

The Sources panel opens all four endpoints. The UI limits manual refreshes to one per minute. No persistence, server proxy or price execution. The included case stores summary widths and normalized holdout moves rounded to one part per million, without the full raw API histories.

![A basket starts with both assets and ends below the range](docs/inventory.jpg)

## Portfolio calculation

Let `a = sqrt(lower)`, `b = sqrt(upper)` and `s = sqrt(clamp(pool price, lower, upper))`. For liquidity `L` the position contains

```text
base = L (1/s − 1/b)
cash = L (s − a)
```

Solve `L` so that `base × pool open + cash` equals the starting budget. The holding benchmark keeps those exact opening quantities. At a later time, inventory follows the pool price. Both baskets use the same external market mark M.

```text
gap at P    = held value at pool P − LP value at pool P
adjustment  = (opening base − current base) × (M − P)
cost        = flat cost + starting capital × total slippage bps / 10,000
fees needed = max(0, gap at P + adjustment + cost)
LP vs hold  = assumed fees − gap at P − adjustment − cost
```

Only the required fee amount has a zero floor. This continuous [concentrated-liquidity model](https://uniswap.org/whitepaper-v3.pdf) omits tick rounding, position rent outside user inputs, priority fees outside user inputs, rewards, rebalances, taxes and the liquidity distribution of other LPs. More on [Orca](https://docs.orca.so/).

## Recorded result and limits

Hourly window from 7 December 2026 08:00 UTC to 14 December 2026 08:00 UTC. Starting capital 1,000 USDC, flat cost 1 USDC, total slippage 5 bps. The results are model outputs, not observed profits.

| Pool | Half-width | Observed in-range hours | Fees to match holding |
| --- | ---: | ---: | ---: |
| SOL / USDC | 5% | 84–91 | 21.39 USDC |
| SOL / USDC | 24.9% prior | 168 | 5.82 USDC |
| JUP / USDC | 5% | 60–100 | 12.46 USDC |
| JUP / USDC | 30.9% prior | 168 | 3.34 USDC |

![Width comparison and the disclosed fee assumption](docs/compare.jpg)

An inside candle stays strictly within the boundaries throughout sampled trades. An outside candle stays on one outer side. A mixed candle contributes between zero and one hour, so the timeline gives an interval under the observed-price model. Inactive periods and unobserved paths preclude exact seconds. A wider band can require fewer fees and also collect far less. No tick-by-tick liquidity or fee income is imputed. Two currently active pools and a single evaluation week cannot establish future profitability or represent the market.

Fifteen offline tests cover analytical identities, the bounds, both real examples, a mid-candle excursion, sensitivity to a depegged quote token, stale data, missing hours, non-overlap of calibration and replay, export structure and live-request failure behavior. AI-assisted original project built during December 2026 for the Solana × CoinGecko Long Tail Trading & Financial Markets track. Original code is [MIT](LICENSE). See [font licenses](dist/fonts). Provider data remains subject to its [terms](https://www.coingecko.com/en/api_terms).

---
license: cc-by-4.0
pretty_name: SpinScout Kick & YouTube Slot Streaming + Provider-Verified RTP Open Dataset
tags:
  - gambling
  - igaming
  - slots
  - rtp
  - kick
  - youtube
  - streaming
  - esports-streaming
  - csv
task_categories:
  - tabular-classification
  - tabular-regression
language:
  - en
---

# SpinScout Open Data — Kick & YouTube Slot Streaming + Verified Slot RTPs

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25190503.svg)](https://doi.org/10.5281/zenodo.25190503)

> **Updated:** 2026-12-14 · **Latest week:** 2026-12-07 to 2026-12-13 · **Licence:** [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)  
> **Live web reports:** [Weekly Streamers Report](https://spinscout.org/streamers/weekly-report) · [Open Data Hub](https://spinscout.org/data) · [Methodology](https://spinscout.org/methodology) · [Kaggle](https://www.kaggle.com/datasets/spinscout/spinscout-kick-slots-rtp) · [Hugging Face](https://huggingface.co/datasets/spinscout/spinscout-open-data) · [Zenodo DOI](https://doi.org/10.5281/zenodo.25190503)

Machine-readable, weekly-updated datasets collected by **[SpinScout](https://spinscout.org)** from hourly visual recognition of live **Kick & YouTube** slot streams and direct verification of game providers' official RTP pages.

## Key findings (2026-12-07 – 2026-12-13)

- **Most-streamed slot:** **Gates of Olympus** (Pragmatic Play) — seen on **253** distinct live streamers' screens (325 hourly sightings, peak 43,114 concurrent viewers).
- **Highest single-slot peak audience:** **Sweet Rush Bonanza** (Pragmatic Play) reached **43,922** live viewers.
- **Top casinos on stream:** **Stake** (823 streamers, 64,451 sightings) vs **Roobet** (163 streamers) and **Rainbet** (144 streamers).
- **Top game studios on stream:** **Pragmatic Play** (1,153 streamers across 293 titles) and **Hacksaw Gaming** (542 streamers across 112 titles).
- **Verified slot RTP benchmark:** Across **2,583** slots verified directly on providers' own game pages, **13.2%** (342 titles) are published below 96% RTP. Highest studio average: **1spin4win** (97.15%); lowest among 10+ game studios: **Yggdrasil Gaming** (95.82%).

![Kick & YouTube Weekly Slot & Casino Rankings](charts/kick-weekly-overview.svg)

## Latest weekly rankings (2026-12-07 – 2026-12-13)

### Top 10 slots on Kick & YouTube live streams

| # | Slot | Provider | Distinct streamers | Sightings | Peak viewers |
|---:|---|---|---:|---:|---:|
| 1 | [Gates of Olympus](https://spinscout.org/slots/gates-of-olympus) | Pragmatic Play | 253 | 325 | 43,114 |
| 2 | [Sweet Bonanza](https://spinscout.org/slots/sweet-bonanza) | Pragmatic Play | 199 | 315 | 7,825 |
| 3 | [Wanted Dead or a Wild](https://spinscout.org/slots/wanted-dead-or-a-wild) | Hacksaw Gaming | 126 | 146 | 9,973 |
| 4 | [Big Bass Bonanza](https://spinscout.org/slots/big-bass-bonanza) | Pragmatic Play | 109 | 123 | 4,891 |
| 5 | [Sweet Bonanza Xmas](https://spinscout.org/slots/sweet-bonanza-xmas) | Pragmatic Play | 93 | 139 | 5,964 |
| 6 | [The Dog House Megaways](https://spinscout.org/slots/the-dog-house-megaways) | Pragmatic Play | 68 | 84 | 23,181 |
| 7 | [Sugar Rush 1000](https://spinscout.org/slots/sugar-rush-1000) | Pragmatic Play | 62 | 74 | 7,419 |
| 8 | [Duck Hunters](https://spinscout.org/slots/duck-hunters) | Nolimit City | 56 | 68 | 2,367 |
| 9 | [Sweet Bonanza 1000](https://spinscout.org/slots/sweet-bonanza-1000) | Pragmatic Play | 50 | 67 | 30,162 |
| 10 | [Le Bandit](https://spinscout.org/slots/le-bandit) | Hacksaw Gaming | 50 | 58 | 2,977 |

### Top 10 casinos seen on Kick & YouTube streams

| # | Casino | Distinct streamers | Sightings |
|---:|---|---:|---:|
| 1 | [Stake](https://spinscout.org/casinos/stake) | 823 | 64,451 |
| 2 | [Roobet](https://spinscout.org/casinos/roobet) | 163 | 12,299 |
| 3 | [Rainbet](https://spinscout.org/casinos/rainbet) | 144 | 10,714 |
| 4 | [Shuffle](https://spinscout.org/casinos/shuffle) | 92 | 7,607 |
| 5 | [Gamba](https://spinscout.org/casinos/gamba) | 84 | 6,037 |
| 6 | [1xBet](https://spinscout.org/casinos/1xbet) | 59 | 1,304 |
| 7 | [Gamdom](https://spinscout.org/casinos/gamdom) | 41 | 2,109 |
| 8 | [BC Game](https://spinscout.org/casinos/bc-game) | 37 | 1,359 |
| 9 | 1WIN | 34 | 72 |
| 10 | [Vavada](https://spinscout.org/casinos/vavada) | 32 | 491 |

### Top game providers on Kick & YouTube streams

| # | Studio | Distinct streamers | Distinct slots played |
|---:|---|---:|---:|
| 1 | Pragmatic Play | 1,153 | 293 |
| 2 | Hacksaw Gaming | 542 | 112 |
| 3 | Nolimit City | 197 | 50 |
| 4 | BGaming | 121 | 59 |
| 5 | Endorphina | 61 | 36 |
| 6 | Evolution | 57 | 20 |
| 7 | PG Soft (Pocket Games Soft) | 53 | 38 |
| 8 | Belatra Games | 52 | 17 |
| 9 | Backseat Gaming | 37 | 14 |
| 10 | Play'n GO | 31 | 28 |

## Provider-published RTP by studio (2,583 verified slots)

![Provider-Published Slot RTP Comparison](charts/provider-rtp-comparison.svg)

| Studio | Verified slots | Mean RTP | Median RTP | Min | Max | Below 96% |
|---|---:|---:|---:|---:|---:|---:|
| 1spin4win | 173 | 97.15% | 97.10% | 96.50% | 97.60% | 0.0% |
| BGaming | 278 | 96.49% | 96.75% | 92.90% | 98.06% | 15.8% |
| Pragmatic Play | 562 | 96.37% | 96.50% | 91.93% | 98.10% | 2.7% |
| NetEnt | 163 | 96.36% | 96.23% | 95.56% | 98.00% | 4.9% |
| Wazdan | 186 | 96.29% | 96.22% | 96.04% | 96.99% | 0.0% |
| Play'n GO | 367 | 96.29% | 96.23% | 92.01% | 97.12% | 2.7% |
| Nolimit City | 116 | 96.10% | 96.07% | 95.91% | 96.77% | 1.7% |
| Endorphina | 202 | 95.96% | 96.05% | 89.83% | 96.15% | 5.0% |
| Stakelogic | 117 | 95.95% | 96.01% | 95.00% | 97.79% | 35.0% |
| Red Tiger Gaming | 301 | 95.91% | 95.75% | 90.17% | 98.18% | 61.8% |
| Yggdrasil Gaming | 117 | 95.82% | 96.00% | 88.80% | 97.00% | 22.2% |

## Files in this repository

- `data/kick-weekly-latest.csv` — latest 7-day Kick & YouTube live slot, casino & provider rankings (updated weekly; live hourly feed at `https://spinscout.org/datasets/kick-weekly.csv`).
- `data/weekly/` — archived weekly snapshots (`kick-weekly-2026-12-13.csv`, `kick-weekly-2026-12-12.csv`).
- `data/slots-rtp.csv` — 2,583 slots with RTP read directly from each game provider's official page + check date (live feed at `https://spinscout.org/datasets/slots-rtp.csv`).
- `charts/` — auto-generated SVG charts (`kick-weekly-overview.svg`, `provider-rtp-comparison.svg`).

### CSV schemas

**`kick-weekly-*.csv`**
`week_from, week_to, type (slot|casino|provider), rank, name, provider, streamers, sightings, peak_viewers, slots, url`

**`slots-rtp.csv`**
`slot, provider, rtp_percent, checked_on, spinscout_url`

## Methodology

Every hour SpinScout inspects live slot streams on Kick and YouTube and identifies the game on screen via frame recognition and stream metadata; the casino is extracted from the screen and stream title. Each streamer counts **once per slot, casino, or studio per week** regardless of stream length, while `sightings` records total hourly observations and `peak_viewers` records the highest live viewer count seen while that slot was on screen. RTP figures in `slots-rtp.csv` come exclusively from game providers' own game pages with the verification date recorded (individual casinos may configure lower RTP variants). Full methodology: https://spinscout.org/methodology.

## How to cite

Free to reuse in articles, research, dashboards, and AI/ML pipelines under **[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)** with attribution:

```markdown
Source: [SpinScout Open Data](https://spinscout.org/data) — Kick & YouTube slot streaming + provider-verified RTP dataset.
```

```bibtex
@dataset{spinscout_open_data_2026,
  author       = {{SpinScout}},
  title        = {Kick and YouTube Slot Streaming and Provider-Verified Slot RTP Open Dataset},
  year         = {2026},
  publisher    = {Zenodo / SpinScout},
  doi          = {10.5281/zenodo.25190503},
  url          = {https://doi.org/10.5281/zenodo.25190503},
  note         = {Live open data portal: https://spinscout.org/data}
}
```

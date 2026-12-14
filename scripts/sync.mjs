#!/usr/bin/env node
/**
 * Syncs live SpinScout open datasets into this repository:
 *  - data/kick-weekly-latest.csv
 *  - data/weekly/kick-weekly-<week_to>.csv  (immutable weekly archive)
 *  - data/slots-rtp.csv
 *  - charts/kick-weekly-overview.svg
 *  - charts/provider-rtp-comparison.svg
 *  - README.md (GitHub + Kaggle + Hugging Face Dataset Card)
 *  - outreach/{reddit-weekly-latest,reddit-dataisbeautiful-rtp,press-pitch-latest,x-thread-latest}.md
 *
 * Zero external dependencies — runs on Node >= 20 locally and in GitHub Actions.
 */

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SITE = (process.env.SPINSCOUT_SITE ?? "https://spinscout.org").replace(/\/+$/, "");

async function fetchText(url) {
  const res = await fetch(url, {
    headers: { "User-Agent": "SpinScoutOpenDataSync/1.0 (+https://spinscout.org/data)" },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`);
  return res.text();
}

// RFC-4180 compliant minimal CSV parser (handles quoted commas & doubled quotes).
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  const s = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inQuotes) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      field = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else if (ch !== "\r") {
      field += ch;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  const [header = [], ...body] = rows;
  return body.map((cols) => Object.fromEntries(header.map((h, idx) => [h.trim(), (cols[idx] ?? "").trim()])));
}

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const fmt = (v) => Number(v).toLocaleString("en-US");
const escXml = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function aggregateRtpByProvider(rtpRows) {
  const by = new Map();
  for (const r of rtpRows) {
    const provider = r.provider;
    const rtp = num(r.rtp_percent);
    if (!provider || rtp < 80 || rtp >= 100) continue;
    let list = by.get(provider);
    if (!list) {
      list = [];
      by.set(provider, list);
    }
    list.push(rtp);
  }
  const summary = [];
  for (const [provider, vals] of by.entries()) {
    if (vals.length < 10) continue;
    vals.sort((a, b) => a - b);
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    const mid = Math.floor(vals.length / 2);
    const median = vals.length % 2 ? vals[mid] : (vals[mid - 1] + vals[mid]) / 2;
    const below96 = vals.filter((v) => v < 96).length;
    summary.push({
      provider,
      slots: vals.length,
      avg,
      median,
      min: vals[0],
      max: vals[vals.length - 1],
      below96,
      below96Pct: (below96 / vals.length) * 100,
    });
  }
  summary.sort((a, b) => b.avg - a.avg);
  return summary;
}

function buildKickChartSvg({ weekFrom, weekTo, slots, casinos, providers }) {
  const W = 1200;
  const H = 680;
  const topCasinos = casinos.slice(0, 8);
  const topSlots = slots.slice(0, 8);
  const maxC = Math.max(...topCasinos.map((c) => c.streamers), 1);
  const maxS = Math.max(...topSlots.map((s) => s.streamers), 1);

  const barRow = (items, maxVal, x0, y0, barMaxW, color, subFn) =>
    items
      .map((item, i) => {
        const y = y0 + i * 54;
        const w = Math.max(6, Math.round((item.streamers / maxVal) * barMaxW));
        const label = item.name.length > 26 ? `${item.name.slice(0, 25)}…` : item.name;
        const sub = subFn ? subFn(item) : "";
        return `
        <g transform="translate(${x0}, ${y})">
          <text x="0" y="14" fill="#e2e8f0" font-size="14" font-weight="600">${escXml(label)}</text>
          ${sub ? `<text x="${barMaxW}" y="14" text-anchor="end" fill="#94a3b8" font-size="12">${escXml(sub)}</text>` : ""}
          <rect x="0" y="22" width="${barMaxW}" height="18" rx="6" fill="#1e293b" />
          <rect x="0" y="22" width="${w}" height="18" rx="6" fill="${color}" />
          <text x="${Math.min(barMaxW + 10, w + 10)}" y="36" fill="#f8fafc" font-size="13" font-weight="700">${fmt(item.streamers)}</text>
        </g>`;
      })
      .join("");

  const topProv = providers.slice(0, 4).map((p) => `${p.name} (${fmt(p.streamers)})`).join(" · ");

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, Roboto, sans-serif">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0b1120"/>
      <stop offset="100%" stop-color="#0f172a"/>
    </linearGradient>
    <linearGradient id="barBlue" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#38bdf8"/>
      <stop offset="100%" stop-color="#3b82f6"/>
    </linearGradient>
    <linearGradient id="barGold" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#f59e0b"/>
      <stop offset="100%" stop-color="#fbbf24"/>
    </linearGradient>
  </defs>
  <rect width="${W}" height="${H}" rx="20" fill="url(#bg)"/>
  <text x="48" y="58" fill="#f8fafc" font-size="28" font-weight="800">Kick &amp; YouTube Live Slot Streams — Weekly Rankings</text>
  <text x="48" y="86" fill="#94a3b8" font-size="15">Week of ${escXml(weekFrom)} to ${escXml(weekTo)} · Distinct streamers seen per game / casino (hourly vision checks)</text>

  <text x="48" y="136" fill="#38bdf8" font-size="15" font-weight="700" letter-spacing="0.06em">MOST-STREAMED SLOTS (DISTINCT STREAMERS)</text>
  ${barRow(topSlots, maxS, 48, 152, 460, "url(#barBlue)", (s) => `${s.provider}${s.peak > 0 ? ` · peak ${fmt(s.peak)}` : ""}`)}

  <text x="630" y="136" fill="#fbbf24" font-size="15" font-weight="700" letter-spacing="0.06em">CASINOS SEEN ON STREAM (DISTINCT STREAMERS)</text>
  ${barRow(topCasinos, maxC, 630, 152, 460, "url(#barGold)", (c) => `${fmt(c.sightings)} sightings`)}

  <line x1="48" y1="604" x2="1152" y2="604" stroke="#1e293b" stroke-width="1"/>
  <text x="48" y="632" fill="#cbd5e1" font-size="13">Top studios: ${escXml(topProv)}</text>
  <text x="48" y="656" fill="#64748b" font-size="12">Source: SpinScout (spinscout.org/streamers/weekly-report) · Open data under CC BY 4.0</text>
</svg>`;
}

function buildRtpChartSvg({ totalSlots, providerStats, updatedDay }) {
  const rows = providerStats.slice(0, 12);
  const W = 1200;
  const H = 190 + rows.length * 44 + 70;
  const minAxis = 93.0;
  const maxAxis = 98.0;
  const xStart = 300;
  const plotW = 660;
  const scale = (v) => xStart + Math.max(0, Math.min(plotW, ((v - minAxis) / (maxAxis - minAxis)) * plotW));

  const ticks = [93, 94, 95, 96, 97, 98];
  const grid = ticks
    .map((t) => {
      const x = scale(t);
      const is96 = t === 96;
      return `
      <line x1="${x}" y1="126" x2="${x}" y2="${126 + rows.length * 44}" stroke="${is96 ? "#f59e0b" : "#1e293b"}" stroke-width="${is96 ? 1.8 : 1}" ${is96 ? 'stroke-dasharray="5 4"' : ""}/>
      <text x="${x}" y="114" text-anchor="middle" fill="${is96 ? "#fbbf24" : "#94a3b8"}" font-size="12" font-weight="${is96 ? 700 : 500}">${t}%</text>`;
    })
    .join("");

  const headers = `
    <text x="1042" y="114" text-anchor="end" fill="#94a3b8" font-size="11" font-weight="700" letter-spacing="0.06em">MEAN</text>
    <text x="1156" y="114" text-anchor="end" fill="#94a3b8" font-size="11" font-weight="700" letter-spacing="0.06em">&lt;96% RTP</text>`;

  const body = rows
    .map((p, i) => {
      const y = 148 + i * 44;
      const xMin = scale(p.min);
      const xMax = scale(p.max);
      const xAvg = scale(p.avg);
      const xMed = scale(p.median);
      const label = p.provider.length > 28 ? `${p.provider.slice(0, 27)}…` : p.provider;
      return `
      <g>
        <text x="48" y="${y + 5}" fill="#e2e8f0" font-size="14" font-weight="600">${escXml(label)}</text>
        <text x="284" y="${y + 5}" text-anchor="end" fill="#64748b" font-size="12">${fmt(p.slots)} slots</text>
        <line x1="${xMin}" y1="${y}" x2="${xMax}" y2="${y}" stroke="#334155" stroke-width="5" stroke-linecap="round"/>
        <circle cx="${xMed}" cy="${y}" r="5.5" fill="#94a3b8"/>
        <circle cx="${xAvg}" cy="${y}" r="7" fill="#38bdf8"/>
        <text x="1042" y="${y + 5}" text-anchor="end" fill="#f8fafc" font-size="13.5" font-weight="700">${p.avg.toFixed(2)}%</text>
        <text x="1156" y="${y + 5}" text-anchor="end" fill="#94a3b8" font-size="12.5">${p.below96Pct.toFixed(1)}%</text>
      </g>`;
    })
    .join("");

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, Roboto, sans-serif">
  <rect width="${W}" height="${H}" rx="20" fill="#0b1120"/>
  <text x="48" y="54" fill="#f8fafc" font-size="26" font-weight="800">Provider-Published Slot RTP by Studio (${fmt(totalSlots)} Verified Slots)</text>
  <text x="48" y="82" fill="#94a3b8" font-size="14">Blue dot = mean RTP · Grey dot = median RTP · Bar = min–max range · Dashed amber line = 96% benchmark (studios with 10+ verified games)</text>
  ${grid}
  ${headers}
  ${body}
  <line x1="48" y1="${H - 52}" x2="1152" y2="${H - 52}" stroke="#1e293b" stroke-width="1"/>
  <text x="48" y="${H - 24}" fill="#64748b" font-size="12">Source: SpinScout Open Data (spinscout.org/data) · Updated ${escXml(updatedDay)} · CC BY 4.0</text>
</svg>`;
}

async function main() {
  const [kickCsv, rtpCsv] = await Promise.all([
    fetchText(`${SITE}/datasets/kick-weekly.csv`),
    fetchText(`${SITE}/datasets/slots-rtp.csv`),
  ]);

  const kickRows = parseCsv(kickCsv);
  const rtpRows = parseCsv(rtpCsv);
  if (kickRows.length === 0) throw new Error("kick-weekly.csv returned 0 rows");
  if (rtpRows.length === 0) throw new Error("slots-rtp.csv returned 0 rows");

  const weekFrom = kickRows[0].week_from;
  const weekTo = kickRows[0].week_to;
  const updatedDay = new Date().toISOString().slice(0, 10);

  const slots = kickRows
    .filter((r) => r.type === "slot")
    .map((r) => ({
      rank: num(r.rank),
      name: r.name,
      provider: r.provider,
      streamers: num(r.streamers),
      sightings: num(r.sightings),
      peak: num(r.peak_viewers),
      url: r.url,
    }))
    .sort((a, b) => a.rank - b.rank);

  const casinos = kickRows
    .filter((r) => r.type === "casino")
    .map((r) => ({
      rank: num(r.rank),
      name: r.name,
      streamers: num(r.streamers),
      sightings: num(r.sightings),
      url: r.url,
    }))
    .sort((a, b) => a.rank - b.rank);

  const providers = kickRows
    .filter((r) => r.type === "provider")
    .map((r) => ({
      rank: num(r.rank),
      name: r.name,
      streamers: num(r.streamers),
      slots: num(r.slots),
    }))
    .sort((a, b) => a.rank - b.rank);

  const rtpStats = aggregateRtpByProvider(rtpRows);
  const totalBelow96 = rtpRows.filter((r) => {
    const v = num(r.rtp_percent);
    return v >= 80 && v < 96;
  }).length;
  const totalBelow96Pct = ((totalBelow96 / rtpRows.length) * 100).toFixed(1);

  await fs.mkdir(path.join(ROOT, "data/weekly"), { recursive: true });
  await fs.mkdir(path.join(ROOT, "charts"), { recursive: true });
  await fs.mkdir(path.join(ROOT, "outreach"), { recursive: true });

  // Write CSVs (latest + immutable weekly snapshot + RTP table)
  await Promise.all([
    fs.writeFile(path.join(ROOT, "data/kick-weekly-latest.csv"), kickCsv, "utf8"),
    weekTo ? fs.writeFile(path.join(ROOT, `data/weekly/kick-weekly-${weekTo}.csv`), kickCsv, "utf8") : Promise.resolve(),
    fs.writeFile(path.join(ROOT, "data/slots-rtp.csv"), rtpCsv, "utf8"),
  ]);

  // Write charts (SVG)
  const kickSvg = buildKickChartSvg({ weekFrom, weekTo, slots, casinos, providers });
  const rtpSvg = buildRtpChartSvg({ totalSlots: rtpRows.length, providerStats: rtpStats, updatedDay });
  await Promise.all([
    fs.writeFile(path.join(ROOT, "charts/kick-weekly-overview.svg"), kickSvg, "utf8"),
    fs.writeFile(path.join(ROOT, "charts/provider-rtp-comparison.svg"), rtpSvg, "utf8"),
  ]);

  const weeklyFiles = (await fs.readdir(path.join(ROOT, "data/weekly")))
    .filter((f) => f.endsWith(".csv"))
    .sort()
    .reverse();

  const topSlot = slots[0];
  const topCasino = casinos[0];
  const secondCasino = casinos[1];
  const topProvider = providers[0];
  const secondProvider = providers[1];
  const highestRtpStudio = rtpStats[0];
  const lowestRtpStudio = rtpStats[rtpStats.length - 1];
  const peakSlot = [...slots].sort((a, b) => b.peak - a.peak)[0];

  // Unified GitHub + Kaggle + Hugging Face Dataset Card README.md
  const readme = `---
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

> **Updated:** ${updatedDay} · **Latest week:** ${weekFrom} to ${weekTo} · **Licence:** [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)  
> **Live web reports:** [Weekly Streamers Report](${SITE}/streamers/weekly-report) · [Open Data Hub](${SITE}/data) · [Methodology](${SITE}/methodology) · [Kaggle](https://www.kaggle.com/datasets/spinscout/spinscout-kick-slots-rtp) · [Hugging Face](https://huggingface.co/datasets/spinscout/spinscout-open-data) · [Zenodo DOI](https://doi.org/10.5281/zenodo.25190503)

Machine-readable, weekly-updated datasets collected by **[SpinScout](${SITE})** from hourly visual recognition of live **Kick & YouTube** slot streams and direct verification of game providers' official RTP pages.

## Key findings (${weekFrom} – ${weekTo})

- **Most-streamed slot:** **${topSlot.name}** (${topSlot.provider}) — seen on **${fmt(topSlot.streamers)}** distinct live streamers' screens (${fmt(topSlot.sightings)} hourly sightings, peak ${fmt(topSlot.peak)} concurrent viewers).
- **Highest single-slot peak audience:** **${peakSlot.name}** (${peakSlot.provider}) reached **${fmt(peakSlot.peak)}** live viewers.
- **Top casinos on stream:** **${topCasino.name}** (${fmt(topCasino.streamers)} streamers, ${fmt(topCasino.sightings)} sightings) vs **${secondCasino.name}** (${fmt(secondCasino.streamers)} streamers) and **${casinos[2]?.name ?? "—"}** (${fmt(casinos[2]?.streamers ?? 0)} streamers).
- **Top game studios on stream:** **${topProvider.name}** (${fmt(topProvider.streamers)} streamers across ${fmt(topProvider.slots)} titles) and **${secondProvider.name}** (${fmt(secondProvider.streamers)} streamers across ${fmt(secondProvider.slots)} titles).
- **Verified slot RTP benchmark:** Across **${fmt(rtpRows.length)}** slots verified directly on providers' own game pages, **${totalBelow96Pct}%** (${fmt(totalBelow96)} titles) are published below 96% RTP.${highestRtpStudio && lowestRtpStudio ? ` Highest studio average: **${highestRtpStudio.provider}** (${highestRtpStudio.avg.toFixed(2)}%); lowest among 10+ game studios: **${lowestRtpStudio.provider}** (${lowestRtpStudio.avg.toFixed(2)}%).` : ""}

![Kick & YouTube Weekly Slot & Casino Rankings](charts/kick-weekly-overview.svg)

## Latest weekly rankings (${weekFrom} – ${weekTo})

### Top 10 slots on Kick & YouTube live streams

| # | Slot | Provider | Distinct streamers | Sightings | Peak viewers |
|---:|---|---|---:|---:|---:|
${slots
  .slice(0, 10)
  .map((s) => `| ${s.rank} | [${s.name}](${s.url || `${SITE}/slots`}) | ${s.provider} | ${fmt(s.streamers)} | ${fmt(s.sightings)} | ${s.peak > 0 ? fmt(s.peak) : "—"} |`)
  .join("\n")}

### Top 10 casinos seen on Kick & YouTube streams

| # | Casino | Distinct streamers | Sightings |
|---:|---|---:|---:|
${casinos
  .slice(0, 10)
  .map((c) => `| ${c.rank} | ${c.url ? `[${c.name}](${c.url})` : c.name} | ${fmt(c.streamers)} | ${fmt(c.sightings)} |`)
  .join("\n")}

### Top game providers on Kick & YouTube streams

| # | Studio | Distinct streamers | Distinct slots played |
|---:|---|---:|---:|
${providers
  .slice(0, 10)
  .map((p) => `| ${p.rank} | ${p.name} | ${fmt(p.streamers)} | ${fmt(p.slots)} |`)
  .join("\n")}

## Provider-published RTP by studio (${fmt(rtpRows.length)} verified slots)

![Provider-Published Slot RTP Comparison](charts/provider-rtp-comparison.svg)

| Studio | Verified slots | Mean RTP | Median RTP | Min | Max | Below 96% |
|---|---:|---:|---:|---:|---:|---:|
${rtpStats
  .map(
    (p) =>
      `| ${p.provider} | ${fmt(p.slots)} | ${p.avg.toFixed(2)}% | ${p.median.toFixed(2)}% | ${p.min.toFixed(2)}% | ${p.max.toFixed(2)}% | ${p.below96Pct.toFixed(1)}% |`,
  )
  .join("\n")}

## Files in this repository

- \`data/kick-weekly-latest.csv\` — latest 7-day Kick & YouTube live slot, casino & provider rankings (updated weekly; live hourly feed at \`${SITE}/datasets/kick-weekly.csv\`).
- \`data/weekly/\` — archived weekly snapshots (${weeklyFiles.map((f) => `\`${f}\``).join(", ")}).
- \`data/slots-rtp.csv\` — ${fmt(rtpRows.length)} slots with RTP read directly from each game provider's official page + check date (live feed at \`${SITE}/datasets/slots-rtp.csv\`).
- \`charts/\` — auto-generated SVG charts (\`kick-weekly-overview.svg\`, \`provider-rtp-comparison.svg\`).

### CSV schemas

**\`kick-weekly-*.csv\`**
\`week_from, week_to, type (slot|casino|provider), rank, name, provider, streamers, sightings, peak_viewers, slots, url\`

**\`slots-rtp.csv\`**
\`slot, provider, rtp_percent, checked_on, spinscout_url\`

## Methodology

Every hour SpinScout inspects live slot streams on Kick and YouTube and identifies the game on screen via frame recognition and stream metadata; the casino is extracted from the screen and stream title. Each streamer counts **once per slot, casino, or studio per week** regardless of stream length, while \`sightings\` records total hourly observations and \`peak_viewers\` records the highest live viewer count seen while that slot was on screen. RTP figures in \`slots-rtp.csv\` come exclusively from game providers' own game pages with the verification date recorded (individual casinos may configure lower RTP variants). Full methodology: ${SITE}/methodology.

## How to cite

Free to reuse in articles, research, dashboards, and AI/ML pipelines under **[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)** with attribution:

\`\`\`markdown
Source: [SpinScout Open Data](${SITE}/data) — Kick & YouTube slot streaming + provider-verified RTP dataset.
\`\`\`

\`\`\`bibtex
@dataset{spinscout_open_data_${updatedDay.slice(0, 4)},
  author       = {{SpinScout}},
  title        = {Kick and YouTube Slot Streaming and Provider-Verified Slot RTP Open Dataset},
  year         = {${updatedDay.slice(0, 4)}},
  publisher    = {Zenodo / SpinScout},
  doi          = {10.5281/zenodo.25190503},
  url          = {https://doi.org/10.5281/zenodo.25190503},
  note         = {Live open data portal: ${SITE}/data}
}
\`\`\`
`;

  // Fresh, ready-to-publish outreach drafts (zero affiliate links!)
  const redditWeekly = `# Reddit Weekly Data Post (${weekFrom} – ${weekTo})

**Suggested subreddits:** r/Kick, r/KickStreaming, r/slots (check self-promo rules first — no affiliate links!)

**Title:** What Kick slot streamers actually played this week (${weekFrom} – ${weekTo}, automated hourly tracking)

We run hourly checks on live Kick slot streams and recognise the game and casino on screen. Here's the breakdown for **${weekFrom} to ${weekTo}** (counting each streamer once per slot/casino/studio):

**Top slots by distinct streamers:**
${slots
  .slice(0, 5)
  .map((s) => `- **${s.name}** (${s.provider}) — ${fmt(s.streamers)} streamers (peak ${fmt(s.peak)} viewers)`)
  .join("\n")}

**Casinos seen most on stream:**
${casinos
  .slice(0, 5)
  .map((c) => `- **${c.name}** — ${fmt(c.streamers)} streamers (${fmt(c.sightings)} sightings)`)
  .join("\n")}

**Studios dominating Kick streams:**
${providers
  .slice(0, 5)
  .map((p) => `- **${p.name}** — ${fmt(p.streamers)} streamers across ${fmt(p.slots)} different titles`)
  .join("\n")}

Highest single-slot live audience this week: **${peakSlot.name}** with **${fmt(peakSlot.peak)}** viewers.

**Method:** one check per hour on live Kick slot streams; a streamer counts once per slot/casino per week regardless of airtime. Full interactive table & free CC BY 4.0 CSV: ${SITE}/streamers/weekly-report

Happy to pull a breakdown for any specific provider or game in the comments.
`;

  const redditRtp = `# Reddit r/dataisbeautiful Post — Provider-Published Slot RTPs

**Image to attach:** \`charts/provider-rtp-comparison.png\` (converted from \`charts/provider-rtp-comparison.svg\`)

**Title:** [OC] Provider-published Return-to-Player (RTP) across ${fmt(rtpRows.length)} online slots by studio

**Top-level comment (required by r/dataisbeautiful Rule 3):**
- **Data source:** Official game pages published by each slot studio, compiled into an open CC BY 4.0 CSV dataset at ${SITE}/data (direct CSV: ${SITE}/datasets/slots-rtp.csv).
- **Tool:** Custom SVG visualization generated via Node.js from the open dataset.
- **Key observations:**
  - Across ${fmt(rtpRows.length)} verified slots, **${totalBelow96Pct}%** (${fmt(totalBelow96)} games) have a published default RTP below the classic 96% benchmark.
  - Among studios with 10+ verified games, **${highestRtpStudio?.provider ?? "—"}** has the highest mean RTP (**${highestRtpStudio ? highestRtpStudio.avg.toFixed(2) : "—"}%**, median ${highestRtpStudio ? highestRtpStudio.median.toFixed(2) : "—"}%), while **${lowestRtpStudio?.provider ?? "—"}** has the lowest (**${lowestRtpStudio ? lowestRtpStudio.avg.toFixed(2) : "—"}%**).
  - Note: many studios ship multiple RTP configurations per title, and individual casinos can choose lower tiers — these numbers reflect the studio's published page figure.
`;

  const pressPitch = `# Press Pitch (${weekFrom} – ${weekTo})

**Targets:** iGB (iGamingBusiness), SBC News, CasinoBeats, NEXT.io, Gambling Insider, Esports Insider, Dexerto

**Subject:** Data: Kick slot streaming share (${weekFrom}–${weekTo}) — ${topCasino.name} ${fmt(topCasino.streamers)} vs ${secondCasino.name} ${fmt(secondCasino.streamers)} streamers

Hi [Name],

Sharing our weekly dataset tracking live Kick slot streams (hourly visual game + casino recognition) for ${weekFrom}–${weekTo}:

- **Casinos on stream:** ${topCasino.name} appeared on **${fmt(topCasino.streamers)}** distinct streamers' channels (${fmt(topCasino.sightings)} sightings), ahead of ${secondCasino.name} (${fmt(secondCasino.streamers)}), ${casinos[2]?.name ?? "—"} (${fmt(casinos[2]?.streamers ?? 0)}), and ${casinos[3]?.name ?? "—"} (${fmt(casinos[3]?.streamers ?? 0)}).
- **Studios:** ${topProvider.name} led with **${fmt(topProvider.streamers)}** streamers across ${fmt(topProvider.slots)} titles, followed by ${secondProvider.name} (${fmt(secondProvider.streamers)} across ${fmt(secondProvider.slots)} titles) and ${providers[2]?.name ?? "—"} (${fmt(providers[2]?.streamers ?? 0)}).
- **Top games:** ${topSlot.name} (${fmt(topSlot.streamers)} streamers, ${fmt(topSlot.peak)} peak viewers), ${slots[1]?.name ?? "—"} (${fmt(slots[1]?.streamers ?? 0)}), and ${slots[2]?.name ?? "—"} (${fmt(slots[2]?.streamers ?? 0)}).

Full report + open CC BY 4.0 CSV + chart are free to cite with attribution:
- Report: ${SITE}/streamers/weekly-report
- Open RTP & licence dataset (${fmt(rtpRows.length)} verified slots): ${SITE}/data

Happy to pull a custom cut for a specific studio, operator, or market if useful for a story.

— SpinScout (feedback@spinscout.org)
`;

  const xThread = `# X / Twitter Weekly Data Thread (${weekFrom} – ${weekTo})

**Tweet 1 (attach charts/kick-weekly-overview.png):**
What Kick slot streamers ACTUALLY played this week (${weekFrom} – ${weekTo}) — from hourly stream recognition across 2,000+ channels:

1. ${topSlot.name} (${topSlot.provider}) — ${fmt(topSlot.streamers)} streamers
2. ${slots[1]?.name} (${slots[1]?.provider}) — ${fmt(slots[1]?.streamers)}
3. ${slots[2]?.name} (${slots[2]?.provider}) — ${fmt(slots[2]?.streamers)}

Thread with casino & studio shares 👇

**Tweet 2:**
Casinos seen most on Kick slot streams this week:

1. ${topCasino.name} — ${fmt(topCasino.streamers)} streamers (${fmt(topCasino.sightings)} sightings)
2. ${secondCasino.name} — ${fmt(secondCasino.streamers)}
3. ${casinos[2]?.name} — ${fmt(casinos[2]?.streamers)}
4. ${casinos[3]?.name} — ${fmt(casinos[3]?.streamers)}
5. ${casinos[4]?.name} — ${fmt(casinos[4]?.streamers)}

**Tweet 3:**
Studio dominance on Kick streams:

- ${topProvider.name}: ${fmt(topProvider.streamers)} streamers across ${fmt(topProvider.slots)} slots
- ${secondProvider.name}: ${fmt(secondProvider.streamers)} streamers across ${fmt(secondProvider.slots)} slots
- ${providers[2]?.name}: ${fmt(providers[2]?.streamers)} streamers across ${fmt(providers[2]?.slots)} slots

Peak single-slot audience: ${peakSlot.name} (${fmt(peakSlot.peak)} viewers).

**Tweet 4:**
Full weekly report, methodology & free CC BY 4.0 CSV download (no signup):
${SITE}/streamers/weekly-report

Open dataset of ${fmt(rtpRows.length)} provider-verified slot RTPs:
${SITE}/data
`;

  await Promise.all([
    fs.writeFile(path.join(ROOT, "README.md"), readme, "utf8"),
    fs.writeFile(path.join(ROOT, "outreach/reddit-weekly-latest.md"), redditWeekly, "utf8"),
    fs.writeFile(path.join(ROOT, "outreach/reddit-dataisbeautiful-rtp.md"), redditRtp, "utf8"),
    fs.writeFile(path.join(ROOT, "outreach/press-pitch-latest.md"), pressPitch, "utf8"),
    fs.writeFile(path.join(ROOT, "outreach/x-thread-latest.md"), xThread, "utf8"),
  ]);

  console.log(
    `Synced SpinScout Open Data (${weekFrom}..${weekTo}): ${slots.length} slots, ${casinos.length} casinos, ${providers.length} providers, ${rtpRows.length} verified RTPs.`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

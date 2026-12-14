#!/usr/bin/env node
/**
 * Publishes (or updates, never duplicates) the weekly SpinScout Open Data
 * digest to Dev.to via the official Forem REST API.
 *
 * Deduplication key: canonical_url = https://spinscout.org/streamers/weekly-report/<week_to>
 * Requires env: DEVTO_API_KEY
 */
import fs from "node:fs";
import path from "node:path";

const API_KEY = (process.env.DEVTO_API_KEY || "").trim();
if (!API_KEY) {
  console.log("DEVTO_API_KEY not configured — skipping Dev.to publish.");
  process.exit(0);
}

const ROOT = process.cwd();
const SITE = "https://spinscout.org";
const RAW_BASE = "https://raw.githubusercontent.com/spinscout/open-data/main";

function parseCsvLine(line) {
  const out = [];
  let cur = "";
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQ) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQ = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQ = true;
    } else if (ch === ",") {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

function parseCsv(text) {
  const lines = text.trim().split(/\r?\n/);
  const headers = parseCsvLine(lines[0]);
  return lines.slice(1).filter(Boolean).map((line) => {
    const vals = parseCsvLine(line);
    const obj = {};
    headers.forEach((h, i) => {
      obj[h] = vals[i] ?? "";
    });
    return obj;
  });
}

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const fmt = (n) => Math.round(n).toLocaleString("en-US");

async function devtoFetch(url, init = {}) {
  const res = await fetch(url, {
    ...init,
    headers: {
      "api-key": API_KEY,
      "Content-Type": "application/json",
      Accept: "application/vnd.forem.api-v1+json",
      "User-Agent": "SpinScoutOpenData/1.0",
      ...(init.headers || {}),
    },
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Dev.to HTTP ${res.status}: ${text.slice(0, 400)}`);
  }
  return text ? JSON.parse(text) : null;
}

async function main() {
  const kickRows = parseCsv(fs.readFileSync(path.join(ROOT, "data/kick-weekly-latest.csv"), "utf8"));
  const rtpRows = parseCsv(fs.readFileSync(path.join(ROOT, "data/slots-rtp.csv"), "utf8"));
  if (kickRows.length === 0 || rtpRows.length === 0) {
    throw new Error("CSV datasets are empty");
  }

  const weekFrom = kickRows[0].week_from;
  const weekTo = kickRows[0].week_to;
  const canonicalUrl = `${SITE}/streamers/weekly-report/${weekTo}`;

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

  const rtpNums = rtpRows.map((r) => num(r.rtp_percent)).filter((v) => v > 0);
  const below96 = rtpNums.filter((v) => v < 96).length;
  const below96Pct = rtpNums.length > 0 ? ((below96 / rtpNums.length) * 100).toFixed(1) : "0.0";
  const meanRtp = rtpNums.length > 0 ? (rtpNums.reduce((a, b) => a + b, 0) / rtpNums.length).toFixed(2) : "—";

  const topSlot = slots[0];
  const topCasino = casinos[0];
  const secondCasino = casinos[1];
  const topProvider = providers[0];

  const title = `Open Dataset: Weekly Kick & YouTube Slot Streaming Rankings (${weekFrom} – ${weekTo})`;
  const description = `Automated hourly vision telemetry from Kick & YouTube live slot streams (${weekFrom}–${weekTo}) + ${fmt(rtpRows.length)} provider-verified slot RTPs under CC BY 4.0.`;

  const bodyMarkdown = `Every week, **[SpinScout](${SITE}/data)** publishes two open, machine-readable CSV datasets under **CC BY 4.0**:

1. **Live Kick & YouTube slot streaming telemetry** (\`kick-weekly-latest.csv\`) — hourly automated visual recognition across active live streams, counting each streamer once per slot, casino, or studio per week.
2. **Provider-verified slot RTP catalogue** (\`slots-rtp.csv\`) — **${fmt(rtpRows.length)} online slots** with Return-to-Player percentages read directly from each game studio's official product pages (mean official RTP: **${meanRtp}%**, **${below96Pct}%** published below 96%).

## Key Highlights (${weekFrom} – ${weekTo})

- **Most-streamed slot:** **${topSlot.name}** (${topSlot.provider}) — observed on **${fmt(topSlot.streamers)}** distinct streamers' live screens (${fmt(topSlot.sightings)} hourly sightings, peak **${fmt(topSlot.peak)}** viewers).
- **Top casinos on live streams:** **${topCasino.name}** (${fmt(topCasino.streamers)} streamers, ${fmt(topCasino.sightings)} sightings)${secondCasino ? ` vs. **${secondCasino.name}** (${fmt(secondCasino.streamers)} streamers)` : ""}.
- **Leading game studio:** **${topProvider.name}** (${fmt(topProvider.streamers)} streamers across ${fmt(topProvider.slots)} distinct slot titles).

## Top 10 Most-Streamed Slots (${weekFrom} – ${weekTo})

| # | Slot | Provider | Distinct Streamers | Sightings | Peak Viewers |
|---:|---|---|---:|---:|---:|
${slots
  .slice(0, 10)
  .map((s) => `| ${s.rank} | [${s.name}](${s.url || `${SITE}/slots`}) | ${s.provider} | ${fmt(s.streamers)} | ${fmt(s.sightings)} | ${s.peak > 0 ? fmt(s.peak) : "—"} |`)
  .join("\n")}

## Top 10 Casinos Observed on Live Streams

| # | Casino | Distinct Streamers | Sightings |
|---:|---|---:|---:|
${casinos
  .slice(0, 10)
  .map((c) => `| ${c.rank} | ${c.url ? `[${c.name}](${c.url})` : c.name} | ${fmt(c.streamers)} | ${fmt(c.sightings)} |`)
  .join("\n")}

## Provider-Verified Slot RTP Distribution (${fmt(rtpRows.length)} Slots)

![Provider-Published Slot RTP Comparison](${RAW_BASE}/charts/provider-rtp-comparison.png)

## Download the Open Datasets & Mirrors

All CSVs are free to reuse in notebooks, dashboards, articles, and ML pipelines under **[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)** with attribution:

- **Interactive weekly report:** [spinscout.org/streamers/weekly-report/${weekTo}](${canonicalUrl})
- **Live CSV hub & methodology:** [spinscout.org/data](${SITE}/data) · [spinscout.org/methodology](${SITE}/methodology)
- **GitHub (historical weekly snapshots & charts):** [github.com/spinscout/open-data](https://github.com/spinscout/open-data)
- **Kaggle (dataset + starter EDA notebook):** [kaggle.com/datasets/spinscout/spinscout-kick-slots-rtp](https://www.kaggle.com/datasets/spinscout/spinscout-kick-slots-rtp)
- **Hugging Face Hub:** [huggingface.co/datasets/spinscout/spinscout-open-data](https://huggingface.co/datasets/spinscout/spinscout-open-data)
- **Zenodo permanent archive (CERN DOI):** [doi.org/10.5281/zenodo.25190503](https://doi.org/10.5281/zenodo.25190503)
`;

  // Check existing articles to prevent duplicates across multiple sync runs in the same week
  const existing = await devtoFetch("https://dev.to/api/articles/me/all?per_page=50");
  const match = (existing || []).find(
    (a) =>
      a.canonical_url === canonicalUrl ||
      (typeof a.title === "string" && a.title.includes(`${weekFrom} – ${weekTo}`)),
  );

  const payload = {
    article: {
      title,
      published: true,
      body_markdown: bodyMarkdown,
      tags: ["data", "opensource", "analytics", "dataset"],
      canonical_url: canonicalUrl,
      description,
      main_image: `${RAW_BASE}/charts/kick-weekly-overview.png`,
      series: "SpinScout Weekly Open Data",
    },
  };

  if (match) {
    console.log(`Dev.to article for ${weekFrom}–${weekTo} already exists (id=${match.id}): ${match.url} — updating in place.`);
    const updated = await devtoFetch(`https://dev.to/api/articles/${match.id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    console.log(`Dev.to updated: ${updated.url}`);
  } else {
    const created = await devtoFetch("https://dev.to/api/articles", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    console.log(`Dev.to published: ${created.url} (id=${created.id})`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

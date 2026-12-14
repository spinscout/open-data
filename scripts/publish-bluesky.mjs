#!/usr/bin/env node
/**
 * Publishes the weekly SpinScout Open Data summary + PNG chart to Bluesky
 * via the official ATProto API (zero external dependencies).
 *
 * Deduplication: inspects the account's recent feed and skips if a post
 * already mentions the current week's report URL or date range.
 *
 * Requires env: BSKY_HANDLE, BSKY_APP_PASSWORD
 */
import fs from "node:fs";
import path from "node:path";

const HANDLE = (process.env.BSKY_HANDLE || "").trim();
const APP_PASSWORD = (process.env.BSKY_APP_PASSWORD || "").trim();
if (!HANDLE || !APP_PASSWORD) {
  console.log("Bluesky secrets not configured — skipping.");
  process.exit(0);
}

const ROOT = process.cwd();
const PDS = "https://bsky.social";
const SITE = "https://spinscout.org";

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

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const fmt = (n) => Math.round(n).toLocaleString("en-US");

function buildFacets(text) {
  const enc = new TextEncoder();
  const byteIndex = (charIdx) => enc.encode(text.slice(0, charIdx)).byteLength;
  const facets = [];

  for (const m of text.matchAll(/https?:\/\/[^\s)]+/g)) {
    facets.push({
      index: { byteStart: byteIndex(m.index), byteEnd: byteIndex(m.index + m[0].length) },
      features: [{ $type: "app.bsky.richtext.facet#link", uri: m[0] }],
    });
  }
  for (const m of text.matchAll(/(^|\s)(#[A-Za-z0-9_]+)/g)) {
    const start = m.index + m[1].length;
    const tag = m[2].slice(1);
    facets.push({
      index: { byteStart: byteIndex(start), byteEnd: byteIndex(start + m[2].length) },
      features: [{ $type: "app.bsky.richtext.facet#tag", tag }],
    });
  }
  return facets;
}

async function xrpc(endpoint, { method = "GET", token, headers = {}, body } = {}) {
  const res = await fetch(`${PDS}/xrpc/${endpoint}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body,
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Bluesky ${endpoint} HTTP ${res.status}: ${text.slice(0, 400)}`);
  }
  return text ? JSON.parse(text) : null;
}

async function main() {
  const kickRows = parseCsv(fs.readFileSync(path.join(ROOT, "data/kick-weekly-latest.csv"), "utf8"));
  if (kickRows.length === 0) throw new Error("kick-weekly-latest.csv is empty");

  const weekFrom = kickRows[0].week_from;
  const weekTo = kickRows[0].week_to;
  const reportUrl = `${SITE}/streamers/weekly-report/${weekTo}`;

  const slots = kickRows.filter((r) => r.type === "slot").sort((a, b) => num(a.rank) - num(b.rank));
  const casinos = kickRows.filter((r) => r.type === "casino").sort((a, b) => num(a.rank) - num(b.rank));

  const s1 = slots[0];
  const s2 = slots[1];
  const c1 = casinos[0];
  const c2 = casinos[1];

  const session = await xrpc("com.atproto.server.createSession", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier: HANDLE, password: APP_PASSWORD }),
  });
  const token = session.accessJwt;
  const did = session.did;

  // Deduplicate against recent posts
  const feed = await xrpc(`app.bsky.feed.getAuthorFeed?actor=${encodeURIComponent(did)}&limit=20`, { token });
  const alreadyPosted = (feed?.feed || []).some((item) => {
    const t = item?.post?.record?.text || "";
    return t.includes(reportUrl) || t.includes(`${weekFrom} – ${weekTo}`);
  });
  if (alreadyPosted) {
    console.log(`Bluesky post for ${weekFrom} – ${weekTo} already exists — skipping.`);
    return;
  }

  // Upload weekly overview PNG (must be <= 976 KB; ours is ~390 KB)
  const imgPath = path.join(ROOT, "charts/kick-weekly-overview.png");
  const imgBytes = fs.readFileSync(imgPath);
  const uploaded = await xrpc("com.atproto.repo.uploadBlob", {
    method: "POST",
    token,
    headers: { "Content-Type": "image/png" },
    body: imgBytes,
  });

  // Bluesky limit: 300 graphemes
  const text = [
    `Weekly Kick & YouTube slot streams (${weekFrom} – ${weekTo}):`,
    `Top slots: ${s1.name} (${fmt(s1.streamers)})${s2 ? `, ${s2.name} (${fmt(s2.streamers)})` : ""}`,
    `Top casinos: ${c1.name} (${fmt(c1.streamers)})${c2 ? `, ${c2.name} (${fmt(c2.streamers)})` : ""}`,
    `Full open CSV & report: ${reportUrl}`,
    `#OpenData #DataViz #iGaming`,
  ].join("\n");

  if ([...text].length > 300) {
    throw new Error(`Bluesky post exceeds 300 graphemes (${[...text].length})`);
  }

  const created = await xrpc("com.atproto.repo.createRecord", {
    method: "POST",
    token,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      repo: did,
      collection: "app.bsky.feed.post",
      record: {
        $type: "app.bsky.feed.post",
        text,
        facets: buildFacets(text),
        langs: ["en"],
        createdAt: new Date().toISOString(),
        embed: {
          $type: "app.bsky.embed.images",
          images: [
            {
              alt: `SpinScout weekly Kick & YouTube slot and casino streaming rankings (${weekFrom} to ${weekTo})`,
              image: uploaded.blob,
              aspectRatio: { width: 1200, height: 680 },
            },
          ],
        },
      },
    }),
  });

  const rkey = (created.uri || "").split("/").pop();
  console.log(`Bluesky published: https://bsky.app/profile/${session.handle}/post/${rkey}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

#!/usr/bin/env node
/**
 * Publishes the weekly SpinScout Open Data summary + PNG chart to X (Twitter)
 * via the official X Free-tier API using OAuth 1.0a (zero npm dependencies).
 *
 * Deduplication: tracks the last published week_to in data/.social-state.json
 * (committed by weekly-sync.yml) because X Free tier is write-only.
 *
 * Requires env: X_API_KEY, X_API_SECRET, X_ACCESS_TOKEN, X_ACCESS_SECRET
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const API_KEY = (process.env.X_API_KEY || "").trim();
const API_SECRET = (process.env.X_API_SECRET || "").trim();
const ACCESS_TOKEN = (process.env.X_ACCESS_TOKEN || "").trim();
const ACCESS_SECRET = (process.env.X_ACCESS_SECRET || "").trim();

if (!API_KEY || !API_SECRET || !ACCESS_TOKEN || !ACCESS_SECRET) {
  console.log("X (Twitter) secrets not configured — skipping.");
  process.exit(0);
}

const ROOT = process.cwd();
const SITE = "https://spinscout.org";
const STATE_PATH = path.join(ROOT, "data/.social-state.json");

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

function pctEncode(str) {
  return encodeURIComponent(String(str)).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

function oauthHeader(method, rawUrl, extraParams = {}) {
  const u = new URL(rawUrl);
  const baseUrl = `${u.origin}${u.pathname}`;
  const oauthParams = {
    oauth_consumer_key: API_KEY,
    oauth_nonce: crypto.randomBytes(16).toString("hex"),
    oauth_signature_method: "HMAC-SHA1",
    oauth_timestamp: String(Math.floor(Date.now() / 1000)),
    oauth_token: ACCESS_TOKEN,
    oauth_version: "1.0",
  };

  const all = [];
  for (const [k, v] of u.searchParams.entries()) all.push([k, v]);
  for (const [k, v] of Object.entries(extraParams)) all.push([k, String(v)]);
  for (const [k, v] of Object.entries(oauthParams)) all.push([k, v]);
  all.sort((a, b) => (a[0] === b[0] ? (a[1] < b[1] ? -1 : 1) : a[0] < b[0] ? -1 : 1));

  const paramString = all.map(([k, v]) => `${pctEncode(k)}=${pctEncode(v)}`).join("&");
  const baseString = `${method.toUpperCase()}&${pctEncode(baseUrl)}&${pctEncode(paramString)}`;
  const signingKey = `${pctEncode(API_SECRET)}&${pctEncode(ACCESS_SECRET)}`;
  const signature = crypto.createHmac("sha1", signingKey).update(baseString).digest("base64");

  oauthParams.oauth_signature = signature;
  return (
    "OAuth " +
    Object.keys(oauthParams)
      .sort()
      .map((k) => `${pctEncode(k)}="${pctEncode(oauthParams[k])}"`)
      .join(", ")
  );
}

async function uploadMediaPng(imgPath) {
  const url = "https://upload.twitter.com/1.1/media/upload.json";
  const form = new FormData();
  const bytes = fs.readFileSync(imgPath);
  form.append("media", new Blob([bytes], { type: "image/png" }), "kick-weekly-overview.png");
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: oauthHeader("POST", url) },
    body: form,
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`X media upload HTTP ${res.status}: ${text.slice(0, 400)}`);
  }
  const data = JSON.parse(text);
  return data.media_id_string;
}

async function postTweet(text, mediaId) {
  const url = "https://api.twitter.com/2/tweets";
  const body = mediaId ? { text, media: { media_ids: [mediaId] } } : { text };
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: oauthHeader("POST", url),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const respText = await res.text();
  if (!res.ok) {
    throw new Error(`X tweet HTTP ${res.status}: ${respText.slice(0, 400)}`);
  }
  return JSON.parse(respText);
}

async function main() {
  const kickRows = parseCsv(fs.readFileSync(path.join(ROOT, "data/kick-weekly-latest.csv"), "utf8"));
  if (kickRows.length === 0) throw new Error("kick-weekly-latest.csv is empty");

  const weekFrom = kickRows[0].week_from;
  const weekTo = kickRows[0].week_to;

  let state = {};
  if (fs.existsSync(STATE_PATH)) {
    try {
      state = JSON.parse(fs.readFileSync(STATE_PATH, "utf8"));
    } catch {
      state = {};
    }
  }
  if (state.xLastWeekTo === weekTo) {
    console.log(`X tweet for week ending ${weekTo} already published (${state.xLastTweetId}) — skipping.`);
    return;
  }

  const slots = kickRows.filter((r) => r.type === "slot").sort((a, b) => num(a.rank) - num(b.rank));
  const casinos = kickRows.filter((r) => r.type === "casino").sort((a, b) => num(a.rank) - num(b.rank));

  const s1 = slots[0];
  const s2 = slots[1];
  const c1 = casinos[0];
  const c2 = casinos[1];
  const reportUrl = `${SITE}/streamers/weekly-report/${weekTo}`;

  // X counts any URL as 23 chars; keep well under 280 chars
  const text = [
    `Weekly Kick & YouTube slot streams (${weekFrom} – ${weekTo}):`,
    `Top slots: ${s1.name} (${fmt(s1.streamers)})${s2 ? `, ${s2.name} (${fmt(s2.streamers)})` : ""}`,
    `Top casinos: ${c1.name} (${fmt(c1.streamers)})${c2 ? `, ${c2.name} (${fmt(c2.streamers)})` : ""}`,
    `Full open CSV & report: ${reportUrl}`,
    `#OpenData #DataViz`,
  ].join("\n");

  let mediaId = null;
  try {
    mediaId = await uploadMediaPng(path.join(ROOT, "charts/kick-weekly-overview.png"));
  } catch (err) {
    console.warn(`X media upload failed (${err.message}); falling back to text+link card.`);
  }

  const res = await postTweet(text, mediaId);
  const tweetId = res?.data?.id || "";
  console.log(`X published: https://x.com/i/web/status/${tweetId}`);

  state.xLastWeekTo = weekTo;
  state.xLastTweetId = tweetId;
  state.xUpdatedAt = new Date().toISOString();
  fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2) + "\n");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

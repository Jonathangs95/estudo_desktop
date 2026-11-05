import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(ROOT, "dist");
const DATA_FILE = "desktop-impact-data.json";
const PAYLOAD_MANIFEST = path.join(ROOT, "data", "payload", "manifest.json");
const OPERATIONAL_STORE_FILE = path.join(ROOT, "data", "fluxo_pa_hc_jun_out.csv");

async function copy(relativePath) {
  await fs.cp(path.join(ROOT, relativePath), path.join(DIST, relativePath), {
    recursive: true,
  });
}

function fileNameOnly(value) {
  return typeof value === "string" ? path.basename(value.replaceAll("\\", "/")) : value;
}


function parseSimpleCsv(text) {
  const lines = text.trim().split(/\r?\n/);
  const headers = lines.shift().split(",");
  return lines.map((line) => {
    const values = line.split(",");
    return Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""]));
  });
}

async function enrichStoreOperations(data) {
  try {
    const text = await fs.readFile(OPERATIONAL_STORE_FILE, "utf8");
    const rows = parseSimpleCsv(text);
    const byPdv = new Map(rows.map((row) => [String(row.PDV || "").trim().toUpperCase(), row]));
    const numeric = (value) => value === "" || value == null ? null : Number(value);
    for (const store of data.aaStores || []) {
      const row = byPdv.get(String(store.pdv || "").trim().toUpperCase());
      if (!row) {
        for (const key of ["pa","hc","fluxo_jun","fluxo_jul","fluxo_ago","fluxo_set","fluxo_out","fluxo_media"]) store[key] = null;
        continue;
      }
      store.pa = numeric(row.PA);
      store.hc = numeric(row.HC);
      store.fluxo_jun = numeric(row.FLUXO_JUN);
      store.fluxo_jul = numeric(row.FLUXO_JUL);
      store.fluxo_ago = numeric(row.FLUXO_AGO);
      store.fluxo_set = numeric(row.FLUXO_SET);
      store.fluxo_out = numeric(row.FLUXO_OUT);
      store.fluxo_media = numeric(row.MEDIA_FLUXO);
    }
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
}

async function loadSourceData() {
  const manifest = JSON.parse(await fs.readFile(PAYLOAD_MANIFEST, "utf8"));
  const parts = await Promise.all(
    manifest.parts.map((relativePath) =>
      fs.readFile(path.join(ROOT, "data", relativePath), "utf8"),
    ),
  );
  return JSON.parse(parts.join(""));
}

await fs.rm(DIST, { recursive: true, force: true });
await fs.mkdir(path.join(DIST, "data"), { recursive: true });

for (const item of ["index.html", "app.js", "styles.css", "vendor"]) {
  await copy(item);
}

const sourceData = await loadSourceData();
await enrichStoreOperations(sourceData);

if (sourceData.summary?.source_files) {
  sourceData.summary.source_files = Object.fromEntries(
    Object.entries(sourceData.summary.source_files).map(([key, value]) => [key, fileNameOnly(value)]),
  );
}

await fs.writeFile(
  path.join(DIST, "data", DATA_FILE),
  `${JSON.stringify(sourceData)}\n`,
  "utf8",
);

await fs.writeFile(
  path.join(DIST, "robots.txt"),
  "User-agent: *\nDisallow: /\n",
  "utf8",
);

console.log(`Build concluido: ${DIST}`);

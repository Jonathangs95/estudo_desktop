import fs from "node:fs/promises";
import { applyMarketUpdate } from "./market_update.mjs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(ROOT, "dist");
const DATA_FILE = "desktop-impact-data.json";
const PAYLOAD_MANIFEST = path.join(ROOT, "data", "payload", "manifest.json");
const OPERATIONAL_STORE_FILE = path.join(ROOT, "data", "fluxo_pa_hc_jun_out.csv");
const CURRENT_STORE_FILE = path.join(ROOT, "data", "indicadores_pdv_202611.csv");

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

// Nov/2026: fonte atual, separada dos volumes historicos de agosto e Jun-Out.
async function enrichCurrentStoreOperations(data) {
  const rows = parseSimpleCsv(await fs.readFile(CURRENT_STORE_FILE, "utf8"));
  const numeric = value => value == null || value.trim() === "" ? null : Number(value);
  const indicators = rows.map(row => ({
    pdv: row.pdv.trim().toUpperCase(),
    ibge: numeric(row.ibge),
    nota_space_hunters: numeric(row.nota_space_hunters),
    pa: numeric(row.pa),
    hc: numeric(row.hc),
    senhas_media_2026: numeric(row.senhas_media_2026),
    fluxo_medio_2026: numeric(row.fluxo_medio_2026),
    referencia_indicadores: row.referencia
  }));
  const byPdv = new Map(indicators.map(row => [row.pdv, row]));
  if (byPdv.size !== indicators.length) throw new Error("PDV duplicado na carga atual");
  const matched = new Set();
  for (const store of data.aaStores || []) {
    store.pa_jun_out = store.pa ?? null;
    store.hc_jun_out = store.hc ?? null;
    store.fluxo_media_jun_out = store.fluxo_media ?? null;
    const row = byPdv.get(String(store.pdv || "").trim().toUpperCase());
    if (row && Number(store.ibge) !== row.ibge) throw new Error("IBGE divergente no PDV " + store.pdv);
    if (row) matched.add(row.pdv);
    for (const key of ["nota_space_hunters", "pa", "hc", "senhas_media_2026", "fluxo_medio_2026", "referencia_indicadores"]) {
      store[key] = row?.[key] ?? null;
    }
    store.fluxo_media = store.fluxo_medio_2026;
  }
  data.storeIndicators2026 = indicators;
  data.storeIndicatorsCoverage = {
    referencia: "202611",
    registros: indicators.length,
    correspondentes: matched.size,
    somente_carga_atual: indicators.filter(row => !matched.has(row.pdv)).map(row => row.pdv),
    somente_cadastro: (data.aaStores || []).filter(store => !byPdv.has(String(store.pdv || "").trim().toUpperCase())).map(store => store.pdv)
  };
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
await enrichCurrentStoreOperations(sourceData);
applyMarketUpdate(sourceData, await fs.readFile(path.join(ROOT, "data", "mercado_operadoras_202611.csv"), "utf8"));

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

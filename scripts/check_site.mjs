import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(ROOT, "dist");
const required = [
  "index.html",
  "app.js",
  "styles.css",
  "data/desktop-impact-data.json",
  "vendor/react.production.min.js",
  "vendor/react-dom.production.min.js",
  "vendor/leaflet.js",
  "vendor/leaflet.css",
];

for (const relativePath of required) {
  await fs.access(path.join(DIST, relativePath));
}

const app = await fs.readFile(path.join(DIST, "app.js"), "utf8");
if (app.includes("Método e dados") || app.includes('active === "metodo"')) {
  throw new Error("A pagina Metodo e dados ainda esta acessivel no build.");
}

const dataText = await fs.readFile(
  path.join(DIST, "data", "desktop-impact-data.json"),
  "utf8",
);
if (/\b[A-Z]:\\/i.test(dataText)) {
  throw new Error("O build contem caminho local absoluto do Windows.");
}

const data = JSON.parse(dataText);
const operationalSample = data.aaStores?.find((store) => store.pdv === "4CB1");
if (!operationalSample ||
    operationalSample.pa !== 4 ||
    operationalSample.hc !== 6 ||
    operationalSample.fluxo_jun !== 197 ||
    operationalSample.fluxo_out !== 249 ||
    operationalSample.fluxo_media_jun_out !== 209.4 ||
    operationalSample.fluxo_media !== 211 ||
    operationalSample.fluxo_medio_2026 !== 211 ||
    operationalSample.senhas_media_2026 !== 46 ||
    Math.abs(operationalSample.nota_space_hunters - 8.520190558763492) > 1e-9) {
  throw new Error("Dados de fluxo Jun-Out, PA e HC nao foram incorporados ao payload.");
}

const latest = data.storeIndicators2026 || [];
if (latest.length !== 182 || new Set(latest.map(row => row.pdv)).size !== 182 ||
    data.storeIndicatorsCoverage?.correspondentes !== 181 ||
    latest.filter(row => row.fluxo_medio_2026 == null).length !== 31 ||
    latest.filter(row => row.senhas_media_2026 == null).length !== 2 ||
    latest.filter(row => row.pa == null).length !== 1 ||
    latest.filter(row => row.hc == null).length !== 1 ||
    latest.some(row => row.nota_space_hunters == null)) {
  throw new Error("Carga de indicadores Nov/2026 divergente.");
}

const marketSample = data.generalCities.find(c => c.ibge === 3509502);
if (!marketSample || marketSample.base_claro_bl !== 190036 || marketSample.base_vivo_bl !== 178827 ||
    marketSample.base_desktop_bl !== 79944 || marketSample.share_desktop_bl !== 0.1603 ||
    data.summary.desktop_base_total !== 1029724 || data.marketSummary.total.base_claro_bl !== 1596569 ||
    data.marketSummary.total.base_vivo_bl !== 1535795 || data.marketSummary.total.base_claro_pos !== 4281652 ||
    data.marketSummary.total.base_vivo_pos !== 4874894) throw new Error("Carga de mercado Nov/2026 divergente.");
const expected = {
  desktop_cidades: 173,
  desktop_lojas: 88,
  desktop_cidades_com_loja: 87,
  aa_lojas: 183,
  vivo_cidades: 154,
};

for (const [field, value] of Object.entries(expected)) {
  if (data.summary?.[field] !== value) {
    throw new Error(`Validacao falhou para ${field}: ${data.summary?.[field]}`);
  }
}

for (const ibge of [3545803, 3547502]) {
  const city = data.desktopCities?.find((row) => Number(row.ibge) === ibge);
  if (!city || city.lojas_desktop !== 1 || city.tem_loja_desktop !== true) {
    throw new Error(`LOJA_DESKTOP divergente para IBGE ${ibge}.`);
  }
}

console.log("Check concluido: arquivos, navegacao, privacidade de caminhos e totais principais OK.");

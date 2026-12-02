# Estudo Desktop - Canal AA

Dashboard estatico para analisar a atuacao Desktop, a capilaridade das lojas Canal AA e Vivo, shares municipais, cobertura, capacidade e agrupamentos territoriais no interior de Sao Paulo.

## Estrutura

- `index.html`, `app.js` e `styles.css`: aplicacao web.
- `data/payload/`: fonte derivada versionada em partes; o build monta `dist/data/desktop-impact-data.json` para o navegador.
- `vendor/`: React e Leaflet locais, sem dependencia de CDN.
- `scripts/`: build, validacao e servidor local da versao web.
- `tools/`: processamento e validacao das bases de origem.
- `docs/`: instrucoes de publicacao.
- `source_copies/` e `source_working/`: copias locais ignoradas pelo Git.
- `DesktopImpact.exe` e `launcher.py`: modo desktop local, nao publicado no Vercel.

## Rodar como site

No PowerShell:

```powershell
cd "C:\OneDrive - Claro SA\Jonathan\Desktop\ESTUDO_DESKTOP_OUTPUT\desktop-impact-dashboard"
npm.cmd run check
npm.cmd run dev
```

Abra `http://127.0.0.1:8097`.

Outros comandos:

- `npm.cmd run build`: gera a versao publicavel em `dist/`.
- `npm.cmd run preview`: gera e abre um servidor em `http://127.0.0.1:4173`.
- `npm.cmd run data:update`: reprocessa as fontes configuradas.
- `npm.cmd run check`: valida JavaScript, estrutura publicada, totais principais e ausencia de caminhos locais.

## Rodar como aplicativo local

Execute `DesktopImpact.exe` ou `Abrir_Dashboard.bat`. Esse modo continua disponivel, mas seus arquivos nao entram no Git nem no Vercel.

## Atualizar as bases

O arquivo `dashboard_config.json` aponta para a pasta das fontes. O processo le:

- `ESTUDO_DESKTOP_OUTPUT/input_ESTUDO_DESKTOP_V3xlsx.xlsx`
- `ESTUDO_DESKTOP_OUTPUT/input_BASE_CIDADES_APOIO.xlsx`
- `Senha_Ago.csv`
- `Fluxo.csv`

As fontes originais nao sao alteradas. Copias de trabalho ficam em `source_working/` e resultados derivados em `data/`.

## Publicacao

Leia [`docs/PUBLICACAO_GIT_VERCEL.md`](docs/PUBLICACAO_GIT_VERCEL.md).

O build monta o JSON final usado pelo painel e o entrega ao navegador. Para dados corporativos, mantenha o repositorio privado e proteja o acesso ao projeto Vercel.

## Indicadores operacionais — novembro/2026

`data/indicadores_pdv_202611.csv`: carga da base V4 com nota Space Hunters municipal (IBGE), PA, HC, média de senhas e fluxo médio de 2026. Células vazias são indisponíveis; zero informado é preservado. O build aplica a carga por PDV, preservando os volumes históricos de agosto e Jun-Out. A carga contém 182 PDVs, 181 em comum com o cadastro histórico de 183. `3YCJ` está somente na carga V4; `HFQJ` e `XPTO1547` permanecem no cadastro histórico sem indicadores atuais. Não houve alteração da capilaridade histórica nem substituição presumida de códigos. A carga integral e as divergências constam no JSON gerado.

## Mercado por município — novembro/2026

A fonte comercial vigente é `data/mercado_operadoras_202611.csv` (581 municípios, IBGE único, V4 guia GERAL). O build substitui bases e shares locais de BL (Claro, Vivo, Desktop) e Pós (Claro, Vivo), recalcula totais, clusters, rankings e exposição regional. Shares da planilha são percentuais de 0 a 100; o JSON do painel utiliza frações de 0 a 1. Shares agregados são soma de bases dividida pela soma de mercados municipais estimados por produto (mediana das estimativas base/share válidas por município), não média por população. Os campos legados `*_pop_ponderado` continuam como aliases de compatibilidade, agora com ponderação por mercado. O cadastro, as distâncias e as classificações operacionais anteriores não foram recalibrados; `data/payload` e o CSV específico de agosto permanecem snapshots históricos, com atualização de mercado aplicada no build. Bases dos registros de PDV são municipais e não devem ser somadas entre lojas.

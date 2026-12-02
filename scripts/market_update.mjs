export function applyMarketUpdate(data, text) {
  const lines=text.replace(/^\uFEFF/,"").trim().split(/\r?\n/);
  const expected="IBGE,CLARO_BASE_BL,CLARO_MARKET_SHARE_BL,VIVO_BASE_BL,VIVO_MARKET_SHARE_BL,DESKTOP_BASE_BL,DESKTOP_MARKET_SHARE_BL,CLARO_BASE_POS,CLARO_MARKET_SHARE_POS,VIVO_BASE_POS,VIVO_MARKET_SHARE_POS";
  if(lines.shift()!==expected) throw Error("Cabeçalho de mercado inválido");
  const market=new Map();
  const median=xs=>{xs=xs.sort((a,b)=>a-b);return xs.length?(xs[Math.floor((xs.length-1)/2)]+xs[Math.floor(xs.length/2)])/2:null};
  const sum=(rows,k)=>rows.reduce((s,r)=>s+(Number(r[k])||0),0);
  const bases=["base_claro_bl","base_vivo_bl","base_desktop_bl","base_claro_pos","base_vivo_pos"];
  const shares=["share_claro_bl","share_vivo_bl","share_desktop_bl","share_claro_pos","share_vivo_pos"];
  for(const line of lines){
    const raw=line.split(",");
    if(raw.length!==11||raw.some(v=>v.trim()===""||!Number.isFinite(Number(v))))throw Error("Linha de mercado inválida");
    const [ibge,...vals]=raw.map(Number);
    if(market.has(ibge)||!Number.isInteger(ibge))throw Error("IBGE duplicado");
    const r={};
    for(let i=0;i<5;i++){
      if(vals[2*i]<0||vals[2*i+1]<0||vals[2*i+1]>100)throw Error("Valor fora do domínio");
      r[bases[i]]=vals[2*i];r[shares[i]]=vals[2*i+1]/100;
    }
    const denom=indices=>median(indices.filter(i=>r[bases[i]]>0&&r[shares[i]]>0).map(i=>r[bases[i]]/r[shares[i]]));
    r.mercado_bl_estimado=denom([0,1,2]);r.mercado_pos_estimado=denom([3,4]);
    if(!(r.mercado_bl_estimado>0&&r.mercado_pos_estimado>0))throw Error("Mercado sem denominador: "+ibge);
    r.base_claro=r.base_claro_bl;r.base_desktop=r.base_desktop_bl;r.share_claro=r.share_claro_bl;r.share_desktop=r.share_desktop_bl;r.share_desktop_bl_geral=r.share_desktop_bl;
    r.share_combinado_potencial=r.share_claro_bl+r.share_desktop_bl;
    r.referencia_mercado="202611";
    market.set(ibge,r);
  }
  if(market.size!==581||data.generalCities.some(c=>!market.has(Number(c.ibge))))throw Error("Cobertura municipal incompleta");
  const aggregate=rows=>{
    const out={};
    for(const key of [...bases,"mercado_bl_estimado","mercado_pos_estimado"])out[key]=sum(rows,key);
    for(let i=0;i<5;i++){const den=out[i<3?"mercado_bl_estimado":"mercado_pos_estimado"];out[shares[i]]=den?out[bases[i]]/den:null}
    out.base_claro=out.base_claro_bl;out.base_desktop=out.base_desktop_bl;out.share_claro=out.share_claro_bl;out.share_desktop=out.share_desktop_bl;
    out.referencia_mercado="202611";
    return out;
  };
  function walk(x){
    if(!x||typeof x!=="object")return;
    if(Array.isArray(x)){x.forEach(walk);return}
    for(const value of Object.values(x))if(value&&typeof value==="object")walk(value);
    const r=market.get(Number(x.ibge??x.receptor_ibge));
    if(r){Object.assign(x,r);if("base_desktop_por_mil_hab" in x)x.base_desktop_por_mil_hab=x.populacao?1000*r.base_desktop/x.populacao:null;
      if("base_desktop_cidade" in x)x.base_desktop_cidade=r.base_desktop;
    }
    if("receptor_ibge" in x&&"ibge" in x){
      const dest=market.get(Number(x.receptor_ibge));
      if(dest){x.receptor_base_claro=dest.base_claro;x.receptor_base_desktop=dest.base_desktop;}
    }
  }
  for(const key of ["generalCities","desktopCities","aaCities","vivoCities","aaStores","receptors","clusterCandidates"])walk(data[key]);
  const cities=data.desktopCities,withAa=cities.filter(c=>c.tem_loja_aa),noAa=cities.filter(c=>!c.tem_loja_aa);
  const full=aggregate(cities),yes=aggregate(withAa),no=aggregate(noAa);
  Object.assign(data.summary,{
    referencia_mercado:"202611",desktop_base_total:full.base_desktop,desktop_base_com_aa:yes.base_desktop,desktop_base_sem_aa:no.base_desktop,
    desktop_base_sem_aa_pct:no.base_desktop/full.base_desktop,share_desktop_ponderado_total:full.share_desktop,share_desktop_ponderado_com_aa:yes.share_desktop,share_desktop_ponderado_sem_aa:no.share_desktop,
    share_claro_bl_pop_ponderado:full.share_claro_bl,share_vivo_bl_pop_ponderado:full.share_vivo_bl,share_claro_pos_pop_ponderado:full.share_claro_pos,share_vivo_pos_pop_ponderado:full.share_vivo_pos,
    desktop_base_zero:cities.filter(c=>c.base_desktop===0).length,pindorama_share_desktop_nulo:cities.filter(c=>c.municipio==="PINDORAMA"&&c.share_desktop==null).length
  });
  data.marketSummary={total:full,com_aa:yes,sem_aa:no,metodo:"Soma das bases / soma do mercado municipal estimado por produto; mediana das estimativas base/share positivas por município. Cadastro e distâncias históricos mantidos."};
  for(const seg of data.coverageSegments){
    const group=cities.filter(c=>c.status_competitivo===seg.segmento);
    if(group.length!==seg.cidades)throw Error("Segmento incompatível: "+seg.segmento);
    Object.assign(seg,aggregate(group));
  }
  for(const cluster of data.clusterCandidates){
    Object.assign(cluster,aggregate(cluster.members));
  }
  for(const r of data.receptors){
    const assigned=cities.filter(c=>Number(c.receptor_ibge)===Number(r.receptor_ibge));
    const external=assigned.filter(c=>!c.tem_loja_aa),local=assigned.filter(c=>c.tem_loja_aa);
    const b=sum(external,"base_desktop"),total=sum(assigned,"base_desktop"),major=[...assigned].sort((a,b)=>b.base_desktop-a.base_desktop)[0];
    Object.assign(r,{
      base_desktop_total:total,base_desktop_sem_aa:b,base_desktop_com_aa:sum(local,"base_desktop"),base_sem_aa_por_loja:r.lojas?b/r.lojas:null,base_total_por_loja:r.lojas?total/r.lojas:null,
      distancia_media_ponderada_sem_aa_km:b?external.reduce((s,c)=>s+c.base_desktop*(Number(c.distancia_receptor_km)||0),0)/b:0,
      maior_origem:major?.municipio??null,maior_origem_base:major?.base_desktop??null
    });
    const stores=data.aaStores.filter(s=>Number(s.ibge)===Number(r.receptor_ibge));
    for(const s of stores)s.demanda_externa_teorica=stores.length?b/stores.length:0;
  }
  for(const g of data.impactGroups){
    g.demanda_externa_teorica=sum(data.aaStores.filter(s=>s.grupo===g.grupo),"demanda_externa_teorica");
  }
  const sort=(rows,key)=>[...rows].sort((a,b)=>(Number(b[key])||0)-(Number(a[key])||0));
  data.clusterCandidates=sort(data.clusterCandidates,"base_desktop");
  data.top.cidades_sem_aa_por_base=sort(noAa,"base_desktop").slice(0,25);
  data.top.cidades_com_aa_por_base=sort(withAa,"base_desktop").slice(0,25);
  data.top.cidades_sem_vivo_por_base=sort(cities.filter(c=>!c.tem_loja_vivo),"base_desktop").slice(0,25);
  data.top.receptores_por_base_sem_aa=sort(data.receptors,"base_desktop_sem_aa").slice(0,25);
  data.top.cidades_mais_distantes=sort(noAa,"distancia_receptor_km").slice(0,25);
  data.top.maiores_shares_sem_aa=sort(noAa,"share_desktop").slice(0,25);
  if(data.quality?.checks){
    data.quality.checks.desktop_share_null=cities.filter(c=>c.share_desktop==null).length;
    data.quality.checks.desktop_base_zero=cities.filter(c=>c.base_desktop===0).length;
    data.quality.issues.share_desktop_null_rows=cities.filter(c=>c.share_desktop==null).map(c=>({municipio:c.municipio,ibge:c.ibge,base_desktop:c.base_desktop,status_cobertura:c.status_cobertura}));
    data.quality.issues.base_desktop_zero_rows=cities.filter(c=>c.base_desktop===0).map(c=>({municipio:c.municipio,ibge:c.ibge,share_desktop:c.share_desktop,status_cobertura:c.status_cobertura}));
    data.quality.method.push("Bases e shares municipais atualizados pela V4 nov/2026. Share agregado = soma de bases / soma de mercados municipais estimados; classificações e cadastro de cobertura históricos não recalibrados.");
  }
  return data;
}

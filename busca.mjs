import {modelo} from './ia.mjs'
import fs from 'node:fs'
import path from 'node:path'
import {pathToFileURL} from 'node:url'

export const sites='tecla.io nexton.dev revelo.com bairesdev.com toptal.com turing.com arc.dev crossover.com onstrider.com howdy.com andela.com lemon.io getonbrd.com torre.ai wellfound.com remotive.com himalayas.app weworkremotely.com remoteok.com workingnomads.com'.split(' ')
const fontes={'remotive.com':'/api/remote-jobs','remoteok.com':'/api','himalayas.app':'/jobs/api'}
const area=/software|developer|desenvolvedor|programador|data\b|dados|machine learning|analytics|business intelligence|\bbi\b|back.?end|front.?end|full.?stack|devops|cloud engineer|\bsre\b|platform engineer|\bAI\b|inteligência artificial|engineering manager|site reliability|qa engineer|ml engineer|llm|rag|langchain|langgraph|genai|generative ai|ai engineer|ai agents?/i
const local=/worldwide|anywhere|global|bra[sz]il|latam|latin america|south america|\bamericas\b|\bBR\b/i
const PORTAIS_LOGIN=new Set(['linkedin.com','getonbrd.com','programathor.com.br','geekhunter.com','coodesh.com'])

const EXCLUIR_TITULO=/\b(shopify|sap\b|abap|delphi|ios\b|android|mobile|flutter|swift|kotlin|qa\b|quality|testes|aem\b|release engineer|cloud security|aws engineer|systems engineer|site reliability|\bsre\b|devops|front[- ]?end)\b/i
const EXCLUIR_STACK_PRIMARIA=/^\s*(ruby on rails|php|laravel|\.net|c#|java\b|golang|\bgo\b|oracle integration|node\.js,\s*angular|node\.js,\s*express|react,\s*typescript,\s*node\.js|typescript,\s*react,\s*node\.js|cypress|selenium)/i
const MATCH_TITULO_FORTE=/\b(ai engineer|ia|llm|rag|langgraph|langchain|python|data engineer|dados)\b/i
const MATCH_PERFIL=/\b(python|pyspark|fastapi|django|pytorch|tensorflow|scikit[- ]?learn|langgraph|langchain|llms?|rag|mcp|a2a|generative ai|ia generativa|ai engineer|engenheir[oa] de ia|ia agentica|ai agents?|agentes? de ia|multiagentes?|voice ai|machine learning|data engineer|engenharia de dados|engenheir[oa]\(?a?\)? de dados|analytics engineer|databricks|dbt|airflow|bigquery|snowflake|vetoria[il]s?|vector|embeddings?)\b/i

const limpar=s=>String(s??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
const normUrl=u=>String(u??'').split(/[?#]/)[0].trim()

export function lerHistorico(arquivo='historico.txt'){
 if(!fs.existsSync(arquivo))return new Set()
 return new Set(
  fs.readFileSync(arquivo,'utf8')
   .split(/\r?\n/)
   .map(normUrl)
   .filter(Boolean)
 )
}

export function nivel(t,meta=[]){
 const valor=[t,...[meta].flat()].join(' ').normalize('NFD').replace(/\p{M}/gu,'').replace(/[_-]/g,' ').toLowerCase()
 if(/\b(senior|sr|staff|lead|leader|lider|principal|manager|gerente|head|director|diretor|especialista|architect|arquiteto|executive|iii|iv)\b/.test(valor))return ''
 if(/\b(estagio|estagiari[oa]|estagiari\b|intern|internship|internships)\b/.test(valor))return 'Estágio'
 if(/\b(junior|jr|entry level|entrylevel|early career|new grad|recem formado)\b/.test(valor))return 'Júnior'
 if(/\b(pleno|plena|mid|middle|midlevel|intermediate|intermediari[oa]|ii)\b/.test(valor))return 'Pleno'
 return ''
}

export function aceita(t,l,meta=[]){return Boolean(area.test(t)&&(!l||local.test(l))&&nivel(t,meta))}

export function parseListaVagas(texto){
 const vagas=[]
 let cur={},secao='',dataRef=''
 for(const raw of String(texto??'').split(/\r?\n/)){
  const s=raw.trim()
  if(!s||/^.+?\s+[—–-]\s+(?:\d{1,2}\/\d{1,2}\/\d{2,4}|ontem|hoje)\b/i.test(s)||/^todas 100%/i.test(s))continue
  if(/^vagas remotas/i.test(s)){dataRef=s;continue}
  if(/^em (d[oó]lar|real)/i.test(s)){secao=s;continue}
  if(/^https?:\/\//i.test(s)){
   if(cur.t){
    let d=''
    try{d=new URL(s).hostname.replace(/^www\./,'')}catch{cur={};continue}
    const sepTitulo=cur.t.lastIndexOf(' | ')
    const t=sepTitulo>-1?cur.t.slice(0,sepTitulo).trim():cur.t.trim()
    const c=sepTitulo>-1?cur.t.slice(sepTitulo+3).trim():d
    const stackRaw=cur.stack||''
    const sepStack=stackRaw.indexOf(' | ')
    const n=(sepStack>-1?stackRaw.slice(0,sepStack):(stackRaw||'Não informado')).trim()
    const stack=(sepStack>-1?stackRaw.slice(sepStack+3):stackRaw).trim()
    const nivelNorm=limpar(n)
    const nivelGrupo=/^(senior|sr|staff|lead|distinguished|especialista|nivel ii)\b/.test(nivelNorm)?'senior':'pleno'
    const moeda=/dolar/.test(limpar(secao))?'usd':'brl'
    const portalTipo=(PORTAIS_LOGIN.has(d)||/\.(gupy\.io|solides\.com\.br)$/i.test(d))?'login':'direto'
    const l=cur.eleg||''
    const contrato=cur.contrato||''
    const sal=cur.sal||''
    vagas.push({
     d,t,c,n,nivelGrupo,stack,l,contrato,sal,moeda,portalTipo,url:s,origem:'lista',secao,dataRef,
     desc:[t,stack,contrato,sal,l].filter(Boolean).join(' | '),
    })
   }
   cur={}
   continue
  }
  const m=s.match(/^(N[ií]vel e stack|Contrato|Elegibilidade|Sal[aá]rio):\s*(.*)$/i)
  if(m){
   const k=limpar(m[1])
   if(k.startsWith('nivel'))cur.stack=m[2]
   else if(k.startsWith('contrato'))cur.contrato=m[2]
   else if(k.startsWith('elegibilidade'))cur.eleg=m[2]
   else if(k.startsWith('salario'))cur.sal=m[2]
  }else if(!cur.t){
   cur.t=s
  }
 }
 return vagas
}

export function combinaPerfil(v){
 const titulo=limpar(v.t)
 const stackPrincipal=limpar(v.stack||v.desc||'')
  .replace(/diferencia(?:l|is):.*$/i,'')
  .replace(/(?:ferramentas?|fluxos?|uso diario|desenvolvimento)[^.;,|]*(?:ia|agentes? de codigo|claude|cursor|codex|copilot)[^.;,|]*/gi,'')
  .replace(/bancos? de dados/gi,'')
  .replace(/plataforma de dados/gi,'')
 if(EXCLUIR_TITULO.test(titulo))return false
 if(EXCLUIR_STACK_PRIMARIA.test(stackPrincipal)&&!MATCH_TITULO_FORTE.test(titulo))return false
 return MATCH_PERFIL.test(titulo+' '+stackPrincipal)
}

export function carregarListaVagas(caminho,{filtrarPerfil=true}={}){
 const texto=fs.readFileSync(caminho,'utf8')
 const parsed=parseListaVagas(texto)
 const unicas=[...new Map(parsed.map(v=>[v.url,v])).values()]
 const vagas=filtrarPerfil?unicas.filter(combinaPerfil):unicas
 return {total:unicas.length,vagas}
}

async function listar(d,offset=0){
 const r=await fetch('https://'+d+fontes[d]+(offset?'?limit=20&offset='+offset:''),{signal:AbortSignal.timeout(20000)})
 if(!r.ok)throw Error(String(r.status))
 const j=await r.json()
 return (j.jobs||j).flatMap(x=>{
  const t=x.position||x.title,l=x.locationRestrictions?.join(', ')||x.location||x.candidate_required_location||''
  const url=x.url||x.guid||x.applicationLink
  const meta=[x.seniority,x.employmentType,x.job_type,x.tags].flat().filter(Boolean)
  if(!t||!aceita(t,l,meta)||!/^https:\/\//i.test(url))return []
  return [{
   d,t,l,url,n:nivel(t,meta),nivelGrupo:'pleno',moeda:'usd',portalTipo:'direto',origem:'api',
   c:x.company||x.companyName||x.company_name||d,
   stack:'',contrato:'',sal:'',
   desc:(x.excerpt||x.description||'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').slice(0,300),
  }]
 })
}

const h=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const link=(url,title)=>'<a target="_blank" rel="noreferrer" href="'+h(url)+'">'+h(title)+'</a>'

export async function painel(cvs,opts={}){
 const {lista=null,todas=false,somenteLista=false}=opts
 const status=[]
 const resultados=[]
 const caminhoLista=lista===false?null:(lista||(fs.existsSync('vagas-importadas.txt')?'vagas-importadas.txt':null))

 if(caminhoLista){
  if(fs.existsSync(caminhoLista)){
   const resLista=carregarListaVagas(caminhoLista,{filtrarPerfil:!todas})
   resultados.push(...resLista.vagas)
   status.push(path.basename(caminhoLista)+' · '+resLista.vagas.length+'/'+resLista.total+(todas?' (todas)':''))
  }else if(lista){
   status.push(lista+' não encontrado')
  }
 }

 if(!somenteLista){
  const apiRes=(await Promise.all(Object.keys(fontes).map(async d=>{
   try{
    const a=await listar(d)
    if(d==='himalayas.app'){
     for(let offset=20;offset<200;offset+=20){
      try{a.push(...await listar(d,offset))}catch{status.push(d+' · consulta parcial');break}
     }
    }
    status.push(d+' · '+a.length)
    return a
   }catch(e){
    status.push(d+' indisponível ('+e.message+')')
    return []
   }
  }))).flat()
  resultados.push(...apiRes)
 }

 const mapa=new Map()
 for(const x of resultados)if(!mapa.has(x.url))mapa.set(x.url,x)
 const vagas=[...mapa.values()]
 console.log(status.join(' | '))

 if(vagas.length){
  const ia=await modelo()
  const vec=async a=>(await ia(a,{pooling:'mean',normalize:true})).tolist()
  const perfis=[]
  for(const cv of cvs)perfis.push(...await vec(cv.texto.slice(0,4200).match(/[\s\S]{1,420}/g)))
  for(let i=0;i<vagas.length;i+=8){
   const lote=vagas.slice(i,i+8)
   const vs=await vec(lote.map(x=>x.t+' '+(x.stack||x.desc)))
   lote.forEach((x,k)=>x.score=Math.max(...perfis.map(p=>p.reduce((s,v,j)=>s+v*vs[k][j],0))))
  }
  vagas.sort((a,b)=>b.score-a.score)
  console.log('Primeiras vagas:',vagas.slice(0,3).map(x=>[x.score.toFixed(3),x.t,x.c,x.url]))
 }

 const historico=lerHistorico()
 for(const x of vagas)x.enviada=historico.has(normUrl(x.url))

 let cidadeLocal=''
 try{cidadeLocal=String(JSON.parse(fs.readFileSync('perfil.json','utf8')).cidade||'').split(',')[0].trim()}catch{}
 const busca=(d,q,l,rotulo='Remoto')=>link('https://www.google.com/search?q='+encodeURIComponent('site:'+d+' '+q+' '+l+' (junior OR jr OR pleno OR "mid-level" OR estágio OR internship OR intern) -senior -sênior -staff -lead -principal'),rotulo)

 const cards=vagas.map(x=>{
  const buscaTxt=limpar([x.t,x.c,x.n,x.stack,x.l,x.d,x.contrato,x.sal].join(' '))
  const badges=[
   '<span class="badge score">Match '+Number(x.score||0).toFixed(2)+'</span>',
   '<span class="badge">'+h(x.n||'Nível a confirmar')+'</span>',
   '<span class="badge '+(x.moeda==='usd'?'usd':'brl')+'">'+(x.moeda==='usd'?'USD':'BRL')+'</span>',
   '<span class="badge '+(x.portalTipo==='direto'?'direto':'login')+'">'+(x.portalTipo==='direto'?'Form direto':'Login')+'</span>',
   '<span class="badge origem">'+(x.origem==='lista'?'Lista':'API')+'</span>',
   x.enviada?'<span class="badge enviada">Enviada</span>':'',
  ].join('')
  const extra=[x.contrato,x.sal].filter(Boolean).join(' · ')
  const corpo=x.stack||x.desc
  return '<article class="card'+(x.enviada?' is-enviada':'')+'" data-origem="'+h(x.origem)+'" data-nivel="'+h(x.nivelGrupo)+'" data-moeda="'+h(x.moeda)+'" data-portal="'+h(x.portalTipo)+'" data-enviada="'+(x.enviada?'1':'0')+'" data-busca="'+h(buscaTxt)+'">'+
   '<div class="top"><b>'+link(x.url,x.t)+'</b> · '+h(x.c)+'</div>'+
   '<div class="badges">'+badges+'</div>'+
   '<div class="meta">'+h(x.l||'Local a confirmar')+(extra?' · '+h(extra):'')+' · '+link('https://'+x.d,x.d)+'</div>'+
   '<small>'+h(corpo)+'</small>'+
   '</article>'
 }).join('')

 const script=`<script>
const fOrigem=document.getElementById('f-origem'),fNivel=document.getElementById('f-nivel'),fMoeda=document.getElementById('f-moeda'),fPortal=document.getElementById('f-portal'),fOcultar=document.getElementById('f-ocultar'),fBusca=document.getElementById('f-busca'),contador=document.getElementById('contador'),cards=[...document.querySelectorAll('article.card')];
function norm(s){return (s||'').normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase();}
function filtrar(){
 const o=fOrigem.value,n=fNivel.value,m=fMoeda.value,p=fPortal.value,oc=fOcultar.checked,q=norm(fBusca.value.trim());
 let vis=0;
 for(const c of cards){
  const ok=(!o||c.dataset.origem===o)&&(!n||c.dataset.nivel===n)&&(!m||c.dataset.moeda===m)&&(!p||c.dataset.portal===p)&&(!oc||c.dataset.enviada!=='1')&&(!q||c.dataset.busca.includes(q));
  c.hidden=!ok;
  if(ok)vis++;
 }
 contador.textContent='Mostrando '+vis+' de '+cards.length+' vagas';
}
[fOrigem,fNivel,fMoeda,fPortal,fOcultar,fBusca].forEach(el=>el.addEventListener('input',filtrar));
[fOrigem,fNivel,fMoeda,fPortal,fOcultar].forEach(el=>el.addEventListener('change',filtrar));
filtrar();
</script>`

 const html='<!doctype html><html lang="pt-BR"><meta charset=utf-8><meta name="viewport" content="width=device-width,initial-scale=1"><title>Minhas vagas</title><style>'+
  'body{max-width:1080px;margin:3% auto;padding:16px;font:16px/1.5 system-ui;background:#f4f7fa;color:#173447}'+
  'a{color:#05695e}h1{margin-bottom:4px}.sub{margin-top:0;color:#486274}'+
  '.filtros{background:#fff;padding:14px 16px;border-radius:12px;display:flex;flex-wrap:wrap;gap:10px 14px;align-items:center;margin:14px 0;box-shadow:0 1px 3px rgba(0,0,0,.06)}'+
  '.filtros select,.filtros input[type=search]{padding:7px 10px;border:1px solid #c5d1da;border-radius:8px;font:inherit;background:#fff;color:#173447}'+
  '.filtros input[type=search]{flex:1;min-width:190px}'+
  '.filtros label{display:inline-flex;align-items:center;gap:6px;cursor:pointer;user-select:none}'+
  '#contador{font-weight:600;color:#05695e;margin:8px 0}'+
  'article,table{background:#fff;padding:16px 18px;margin:10px 0;border-radius:12px;width:100%;box-sizing:border-box;box-shadow:0 1px 3px rgba(0,0,0,.05)}'+
  'article.is-enviada{opacity:.68;border-left:4px solid #6b7280}'+
  '.badges{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}'+
  '.badge{display:inline-block;padding:2px 8px;border-radius:999px;font-size:12.5px;font-weight:600;background:#e6eef4;color:#274457}'+
  '.badge.score{background:#05695e;color:#fff}.badge.usd{background:#dcfce7;color:#166534}.badge.brl{background:#e0f2fe;color:#075985}'+
  '.badge.direto{background:#ecfdf5;color:#065f46}.badge.login{background:#fef3c7;color:#92400e}.badge.enviada{background:#374151;color:#fff}'+
  '.meta{font-size:14.5px;color:#355266;margin-bottom:4px}td,th{text-align:left;padding:8px;border-bottom:1px solid #ddd}small{color:#486274}'+
  '</style><h1>Vagas — IA, Python e Dados</h1>'+
  '<p class="sub">'+h(todas?'Lista completa (filtro de perfil desativado)':'Filtradas para IA, Python e Dados')+' · ordenadas por similaridade com seu currículo</p>'+
  '<p>'+h(new Date().toLocaleString('pt-BR'))+' · '+h(status.join(' | '))+'</p>'+
  '<a href="#sites">Buscar nos 20 sites</a>'+
  '<div class="filtros">'+
   '<select id="f-origem"><option value="">Origem: Todas</option><option value="lista">Lista importada</option><option value="api">APIs</option></select>'+
   '<select id="f-nivel"><option value="">Nível: Todos</option><option value="pleno">Pleno / Jr / Aberto</option><option value="senior">Sênior / Lead</option></select>'+
   '<select id="f-moeda"><option value="">Moeda: Todas</option><option value="usd">Em dólar (USD)</option><option value="brl">Em real (BRL)</option></select>'+
   '<select id="f-portal"><option value="">Portal: Todos</option><option value="direto">Form direto</option><option value="login">Com login</option></select>'+
   '<label><input type="checkbox" id="f-ocultar"> Ocultar já enviadas</label>'+
   '<input type="search" id="f-busca" placeholder="Buscar cargo, empresa, stack...">'+
  '</div>'+
  '<div id="contador">Mostrando '+vagas.length+' de '+vagas.length+' vagas</div>'+
  '<p><small>Confira elegibilidade para o Brasil, fuso horário e requisitos no anúncio antes de enviar. Abra a vaga e volte ao terminal.</small></p>'+
  cards+
  '<h2 id="sites">Busca por site via Google</h2><table><tr><th>Portal</th><th>Engenharia de software</th><th>Dados e IA</th></tr>'+
  sites.map(d=>'<tr><td>'+link('https://'+d,d)+'</td>'+['("software engineer" OR developer OR desenvolvedor OR DevOps)','("data engineer" OR "data analyst" OR "data scientist" OR dados OR "machine learning")'].map(q=>'<td>'+busca(d,q,'(remote OR remoto) (Brazil OR Brasil OR LATAM OR worldwide)','Remoto')+(cidadeLocal?' · '+busca(d,q,'"'+cidadeLocal+'"',cidadeLocal):'')+'</td>').join('')+'</tr>').join('')+
  '</table>'+script+'</html>'

 fs.writeFileSync('Vagas.html',html,'utf8')
 return pathToFileURL(path.resolve('Vagas.html')).href
}

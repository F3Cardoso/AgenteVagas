import {painel,sites,aceita,lerHistorico,parseListaVagas,combinaPerfil,carregarListaVagas} from './busca.mjs'
import path from 'node:path'
import {chromium} from 'playwright-core'
import fs from 'node:fs'
import {createInterface} from 'node:readline/promises'
import {modelo} from './ia.mjs'
import assert from 'node:assert/strict'

const args=process.argv.slice(2)
const teste=args.includes('--teste')
const buscar=args.includes('--buscar')
const somenteLista=args.includes('--somente-lista')
const todas=args.includes('--todas')
let lista=null
for(let i=0;i<args.length;i++){
 if(args[i]==='--lista'&&args[i+1]){lista=args[i+1];i++}
 else if(args[i].startsWith('--lista='))lista=args[i].slice('--lista='.length)
}

const PERFIL_ARQ='perfil.json'
const CAMPOS_PERFIL={
 nome:'Primeiro nome',
 sobrenome:'Sobrenome',
 email:'E-mail',
 tel:'Telefone',
 linkedin:'LinkedIn',
 github:'GitHub/Portfólio',
 cidade:'Cidade/País',
}

const rl=createInterface({input:process.stdin,output:process.stdout})
const perguntar=async q=>(await rl.question(q+' ')).trim()
const limpar=s=>String(s??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()

function carregarPerfil(){
 if(!fs.existsSync(PERFIL_ARQ))return {}
 try{return JSON.parse(fs.readFileSync(PERFIL_ARQ,'utf8'))}catch{return {}}
}

function salvarPerfil(p){
 fs.writeFileSync(PERFIL_ARQ,JSON.stringify(p,null,2)+'\n','utf8')
}

async function ler(file){
 if(/docx$/i.test(file)) return (await (await import('mammoth')).default.extractRawText({path:file})).value
 const {PDFParse}=await import('pdf-parse')
 const pdf=new PDFParse({data:fs.readFileSync(file)})
 try{return (await pdf.getText()).text}finally{await pdf.destroy()}
}

let ia
async function ordenar(vaga,cvs){
 ia??=await modelo()
 async function vetores(s){
  const partes=s.replace(/\s+/g,' ').slice(0,6000).match(/.{1,450}(?:\s|$)|.{1,450}/g)
  return (await ia(partes,{pooling:'mean',normalize:true})).tolist()
 }
 const v=await vetores(vaga)
 for(const cv of cvs){
  cv.vec??=await vetores(cv.texto)
  cv.score=v.reduce((sum,a)=>sum+Math.max(...cv.vec.map(b=>a.reduce((t,x,i)=>t+x*b[i],0))),0)/v.length
 }
 cvs.sort((a,b)=>b.score-a.score)
}

async function preencher(page,p,arquivo){
 let n=0
 let pageOrigin=''
 try{pageOrigin=new URL(page.url()).origin}catch{}
 const mainFrame=page.mainFrame()
 for(const frame of page.frames()){
  if(frame!==mainFrame){
   let frameOrigin=''
   try{frameOrigin=new URL(frame.url()).origin}catch{continue}
   if(!pageOrigin||pageOrigin==='null'||!frameOrigin||frameOrigin==='null'||frameOrigin!==pageOrigin)continue
  }
  const inputs=await frame.locator('input').all()
  const anexosConfirmados=[],anexosGenericos=[]
  for(const el of inputs){
   const [tipo,lProp,lCtx,accept]=await el.evaluate(e=>[
    e.type,
    [...Array.from(e.labels||[],l=>l.innerText),e.placeholder,e.getAttribute('aria-label'),e.name,e.id,e.autocomplete].join(' '),
    e.closest('label,div,section,fieldset')?.innerText?.slice(0,120)||'',
    e.getAttribute('accept')||'',
   ])
   const lp=limpar(lProp).replace(/[_-]/g,' ')
   if(tipo==='file'){
    const lc=limpar(lProp+' '+lCtx).replace(/[_-]/g,' ')
    const acceptLimpo=String(accept||'').trim()
    const soImagem=Boolean(acceptLimpo)&&acceptLimpo.split(',').every(x=>/^image\//i.test(x.trim()))
    const naoCurriculoProp=/cover|carta|foto|photo|avatar|imagem|image/.test(lp)
    const naoCurriculoCtx=/cover|carta|foto|photo|avatar|imagem|image/.test(lc)
    if(/curriculo|resume|\bcv\b/.test(lp)&&!naoCurriculoProp)anexosConfirmados.push(el)
    else if(naoCurriculoProp||soImagem)continue
    else if(/curriculo|resume|\bcv\b/.test(lc)&&!naoCurriculoCtx)anexosConfirmados.push(el)
    else if(!naoCurriculoCtx)anexosGenericos.push(el)
    continue
   }
   if(!['text','email','tel','url'].includes(tipo)||!await el.isVisible()||!await el.isEditable()||await el.inputValue())continue
   if(/empresa|company|referencia|indicacao|referr|gestor|recrutador|emergency|password|senha|salario|salary|pretensao|expectation/.test(lp))continue
   const valor=/email|e mail/.test(lp)||tipo==='email'?p.email
    :/linkedin/.test(lp)?p.linkedin
    :/github|git hub|portfolio|portifolio|website/.test(lp)?p.github
    :/telefone|celular|phone|whatsapp|mobile/.test(lp)||tipo==='tel'?p.tel
    :/cidade|city|location|localizacao|localidade|where are you|onde voce mora/.test(lp)?p.cidade
    :/sobrenome|last name|family name|surname/.test(lp)?p.sobrenome
    :/first name|given name|primeiro nome/.test(lp)?p.nome
    :/\bnome\b|\bname\b|fullname|full name/.test(lp)?[p.nome,p.sobrenome].filter(Boolean).join(' ').trim()
    :null
   if(valor){await el.fill(valor,{timeout:2500});n++}
  }
  const alvo=anexosConfirmados.length===1?anexosConfirmados[0]:(anexosConfirmados.length===0&&anexosGenericos.length===1?anexosGenericos[0]:null)
  if(alvo&&!await alvo.evaluate(e=>e.files.length)){
   await alvo.setInputFiles(arquivo,{timeout:4000});console.log('Currículo anexado.');return n
  }
 }
 console.log('Anexe o arquivo manualmente. Não encontrei um campo inequívoco disponível.')
 return n
}

let browser,ctx
async function executar(){
 const cvs=[]
 if(!teste){
  for(const pasta of [process.env.USERPROFILE&&path.join(process.env.USERPROFILE,'Desktop','curriculo'),'Curriculos'].filter(p=>p&&fs.existsSync(p)))
   for(const f of fs.readdirSync(pasta).filter(f=>/\.(pdf|docx)$/i.test(f)&&!f.startsWith('~'))){
    try{
     const file=path.join(pasta,f),texto=await ler(file)
     if(texto.trim().length<40)throw Error('sem texto suficiente')
     cvs.push({file,texto})
    }catch(e){console.log(f,e.message)}
   }
  if(!cvs.length)return console.log('Coloque um PDF com texto ou DOCX na pasta Curriculos e abra novamente.')
 }
 if(buscar)return painel(cvs,{lista,todas,somenteLista})

 if(teste){
  browser=await chromium.launch({channel:'chrome',headless:true})
  ctx=await browser.newContext({viewport:null})
  const page=await ctx.newPage()

  assert.equal(sites.length,20)
  assert(aceita('Junior Data Engineer','Brazil'))
  assert(!aceita('Pleno Software Engineer','US only'))
  assert(!aceita('Junior Sales','Worldwide'))

  await page.setContent('<form><input name="nome"><input type=email><input type=file id=resume><input name=empresa></form>')
  assert.equal(await preencher(page,{nome:'Teste',sobrenome:'Local',email:'a@example.org'},{name:'teste.pdf',mimeType:'application/pdf',buffer:Buffer.from('teste')}),2)
  assert.equal(await page.locator('#resume').evaluate(e=>e.files[0].name),'teste.pdf')
  assert.equal(await page.locator('[name=nome]').inputValue(),'Teste Local')
  assert.equal(await page.locator('[name=empresa]').inputValue(),'')

  await page.setContent('<form>'+
   '<input name="first_name"><input name="last_name">'+
   '<input type="url" name="linkedin_url"><input type="url" name="github_portfolio">'+
   '<input name="city" placeholder="City"><input type="tel" name="whatsapp">'+
   '<input name="password"><input name="salary_expectation"><input name="company">'+
   '<input type="file" id="documento_unico">'+
   '</form>')
  const qtd=await preencher(page,{
   nome:'Maria',sobrenome:'Silva',email:'a@example.org',tel:'+55 11 99999-0000',
   linkedin:'https://www.linkedin.com/in/exemplo',github:'https://github.com/exemplo',cidade:'São Paulo, SP',
  },{name:'cv.pdf',mimeType:'application/pdf',buffer:Buffer.from('cv')})
  assert.equal(qtd,6)
  assert.equal(await page.locator('[name=first_name]').inputValue(),'Maria')
  assert.equal(await page.locator('[name=last_name]').inputValue(),'Silva')
  assert.equal(await page.locator('[name=linkedin_url]').inputValue(),'https://www.linkedin.com/in/exemplo')
  assert.equal(await page.locator('[name=github_portfolio]').inputValue(),'https://github.com/exemplo')
  assert.equal(await page.locator('[name=city]').inputValue(),'São Paulo, SP')
  assert.equal(await page.locator('[name=whatsapp]').inputValue(),'+55 11 99999-0000')
  assert.equal(await page.locator('[name=password]').inputValue(),'')
  assert.equal(await page.locator('[name=salary_expectation]').inputValue(),'')
  assert.equal(await page.locator('[name=company]').inputValue(),'')
  assert.equal(await page.locator('#documento_unico').evaluate(e=>e.files[0].name),'cv.pdf')
  console.log('Formulário OK')

  const amostra=`Vagas remotas — verificadas em 20/12/2026
Em real / Brasil
Engenheiro(a) de Dados Sênior | GCP, BigQuery e Terraform | ATRA
Nível e stack: Sênior | GCP, BigQuery, SQL, Python
Contrato: PJ
Elegibilidade: Remoto Brasil
Salário: Não informado
https://www.linkedin.com/jobs/view/1
Senior Shopify Developer | Remoto | IT Lean
Nível e stack: Sênior | Shopify, agentes de IA
Elegibilidade: Remoto Brasil
https://www.linkedin.com/jobs/view/2
Desenvolvedor SAP HCM Sênior | 4DF Connect
Nível e stack: Sênior | SAP HCM, ABAP
Elegibilidade: Remoto Brasil
https://www.linkedin.com/jobs/view/3
QA Pleno | ASC Solutions
Nível e stack: Pleno | Cypress, Playwright
Elegibilidade: Remoto Brasil
https://ascsolutions.inhire.app/vagas/4
Mid-Level Backend Engineer - Ruby on Rails + PostgreSQL | FullStack
Nível e stack: Pleno | Ruby on Rails, PostgreSQL
Elegibilidade: LATAM
https://www.linkedin.com/jobs/view/5
Em dólar / internacional
Software Engineer – Data & Automation (AI/LLM) | Ignitvio
Nível e stack: Pleno | back-end, engenharia de dados, automação e IA
Elegibilidade: LATAM
https://himalayas.app/companies/ignitvio/jobs/6
Desenvolvedor(a) Full Stack – IA (Python / LangGraph) | Gove (via Coodesh)
Nível e stack: Pleno | Python, FastAPI, LangGraph, RAG
Elegibilidade: Brasil
https://coodesh.com/jobs/7
Desenvolvedor (a) | Mendelics
Nível e stack: Pleno | back-end, Python, APIs
Elegibilidade: Brasil
https://himalayas.app/companies/mendelics/jobs/8
AI Engineer - Generative AI and Agents | Azumo
Nível e stack: Pleno ou superior | Python, LLM, RAG
Elegibilidade: LATAM
https://apply.workable.com/j/9
Desenvolvimento Python Com Foco Em IA Sênior | NTConsult
Nível e stack: Sênior | Python, LLMs, RAG, LangGraph
Elegibilidade: Brasil
https://ntconsult.inhire.app/vagas/10`
  const parsed=parseListaVagas(amostra)
  assert.equal(parsed.length,10)
  assert.equal(parsed[0].t,'Engenheiro(a) de Dados Sênior | GCP, BigQuery e Terraform')
  assert.equal(parsed[0].c,'ATRA')
  assert.equal(parsed[0].nivelGrupo,'senior')
  assert.equal(parsed[5].portalTipo,'direto')
  assert.equal(parsed[6].portalTipo,'login')
  const filtradas=parsed.filter(combinaPerfil)
  const empresas=filtradas.map(v=>v.c)
  assert(empresas.includes('ATRA'))
  assert(empresas.includes('Ignitvio'))
  assert(empresas.includes('Gove (via Coodesh)'))
  assert(empresas.includes('Mendelics'))
  assert(empresas.includes('Azumo'))
  assert(empresas.includes('NTConsult'))
  assert(!empresas.includes('IT Lean'))
  assert(!empresas.includes('4DF Connect'))
  assert(!empresas.includes('ASC Solutions'))
  assert(!empresas.includes('FullStack'))
  if(fs.existsSync('vagas-importadas.txt')){
   const res=carregarListaVagas('vagas-importadas.txt',{filtrarPerfil:true})
   assert(res.total>0)
   assert(res.vagas.length>0)
   assert(res.vagas.length<res.total)
  }
  console.log('Lista OK')

  const listaIa=[{texto:'Cozinheiro de restaurante especializado em massas'},{texto:'Desenvolvedor de software Java e SQL'}]
  await ordenar('Programador Java para desenvolvimento de software',listaIa)
  assert.match(listaIa[0].texto,/Java/)
  return console.log('IA OK')
 }

 const p=carregarPerfil()
 let alterou=false
 for(const [k,q] of Object.entries(CAMPOS_PERFIL)){
  const salvo=p[k]||''
  const resp=await perguntar(salvo?`${q} [${salvo}] (Enter mantém, - limpa)`:`${q} (Enter para pular)`)
  if(resp==='-'){p[k]='';alterou=true}
  else if(resp){p[k]=resp;alterou=true}
  else p[k]=salvo
 }
 if(alterou||(!fs.existsSync(PERFIL_ARQ)&&Object.values(p).some(Boolean)))salvarPerfil(p)

 ctx=await chromium.launchPersistentContext(path.resolve('.chrome-perfil'),{channel:'chrome',viewport:null})
 const page=ctx.pages()[0]||await ctx.newPage()
 console.log('Gerando painel e comparando vagas com seu currículo...')
 await page.goto(await painel(cvs,{lista,todas,somenteLista}))

 async function aba(){
  const tabs=ctx.pages()
  if(tabs.length===1)return tabs[0]
  for(const [i,t] of tabs.entries())console.log(i+1,await t.title())
  const t=tabs[Number(await perguntar('Número da aba?'))-1]
  if(!t)throw Error('Aba inválida')
  return t
 }

 while(ctx.pages().length){
  if((await perguntar('Abra uma vaga no Chrome. Se houver várias, selecione o texto da descrição. Enter para analisar ou S para sair.')).toLowerCase()==='s')break
  try{
   const t=await aba()
   const vaga=await t.evaluate(()=>getSelection().toString().trim()||document.querySelector('.jobs-description,#jobDescriptionText,main,article')?.innerText||document.body.innerText)
   if(vaga.trim().length<40)throw Error('Selecione a descrição completa.')
   console.log(vaga.slice(0,260))
   if((await perguntar('Enter para analisar ou P para pular esta vaga.')).toLowerCase()==='p')continue
   await ordenar(vaga,cvs)
   cvs.forEach((c,i)=>console.log(i+1,c.file,'similaridade',c.score.toFixed(3)))
   const escolha=(await perguntar('Número do currículo (Enter usa #1, P ou 0 para pular)?')).toLowerCase()
   if(escolha==='p'||escolha==='0')continue
   const cv=cvs[escolha?Number(escolha)-1:0]
   if(!cv){console.log('Currículo inválido.');continue}
   await perguntar('Abra o formulário de candidatura e pressione Enter.')
   const form=await aba(),url=form.url()
   if(!url.startsWith('https://'))throw Error('Use HTTPS.')
   const registro=url.split(/[?#]/)[0].trim()
   if(lerHistorico().has(registro))console.log('Atenção, já houve envio registrado neste endereço.')
   console.log(url,cv.file,p)
   if(await perguntar('O site pode receber os dados e o arquivo imediatamente. Digite SIM para preencher e anexar.')!=='SIM'||form.url()!==url)continue
   console.log(await preencher(form,p,cv.file),'campos preenchidos.')
   if(await perguntar('Revise tudo e clique em Enviar no site. Digite OK se confirmou o envio ou Enter para pular.')==='OK')fs.appendFileSync('historico.txt',registro+'\n')
  }catch(e){console.log(e.message)}
 }
}

try{await executar()}finally{rl.close();await ctx?.close();await browser?.close()}

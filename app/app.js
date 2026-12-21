// CM Arquitetura e Interiores · área do cliente · v1 (20/12/2026)
// Telas reaproveitadas da tela de teste aprovada pela Carol; dados no Supabase.
export function iniciar(sb, doc = document, win = window, cfg = {}) {
const $ = id => doc.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const p2 = n => String(n).padStart(2, '0');
const num = i => p2(i + 1);
const TZ = 'America/Belem';
function fmt(ts){ if(!ts) return ''; const d = new Date(ts); const o = {timeZone:TZ}; return `${d.toLocaleDateString('pt-BR',o)} às ${d.toLocaleTimeString('pt-BR',{...o,hour:'2-digit',minute:'2-digit'})}`; }
function fmtD(ts){ if(!ts) return ''; if(/^\d{4}-\d{2}-\d{2}$/.test(ts)){const [y,m,d]=ts.split('-');return `${d}/${m}/${y}`} return new Date(ts).toLocaleDateString('pt-BR',{timeZone:TZ}); }
function hojeISO(){ const d = new Date(new Date().toLocaleString('en-US',{timeZone:TZ})); return `${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())}`; }
async function q(prom){ const {data, error} = await prom; if(error) throw error; return data; }
function erroTexto(e){ const m = (e && (e.message || e.error_description)) || String(e); if(/Invalid login credentials/i.test(m)) return 'E-mail ou senha incorretos.'; if(/Failed to fetch|NetworkError/i.test(m)) return 'Sem conexão com o servidor. Confira a internet e tente de novo.'; return m; }

let ETAPAS = [], ESCOPO = {}, TIPOS = {}, ARQ = 'Carol';
let EU = null, LISTA = [], ULT = {}, P = null, sel = null;
let aba = 'painel', novo = false, drafts = {}, pendente = null, ocupado = false, senhaMostrada = null;
let CONTR = {}, DRIVE = null, abertoFora = null;
const LIMITE = 25 * 1024 * 1024;
const ASSINADOR = 'https://assinador.iti.br/';
const VALIDADOR = 'https://validar.iti.gov.br/';

/* ---------- Dados ---------- */
async function carregarBase(){
  const rows = await q(sb.from('etapas').select('*').order('codigo'));
  ETAPAS = rows.map(r => ({codigo:r.codigo, n:r.nome_interno, c:r.nome_cliente, d:r.descricao, sub:r.subtarefas||[], itens:r.escopo_itens||[], fim:r.subtarefas_fim||[]}));
  ESCOPO = {}; for (const e of ETAPAS) if (e.codigo >= 4) ESCOPO[p2(e.codigo)] = e.itens;
  if (EU.papel === 'arquiteta') {
    const t = await q(sb.from('tipos_servico').select('nome,escopo,ordem').order('ordem'));
    TIPOS = {}; for (const x of t) TIPOS[x.nome] = x.escopo;
  }
}
async function carregarLista(){
  LISTA = await q(sb.from('projetos').select('id,cliente_nome,cliente_email,cliente_id,imovel,tipo,escopo,obra,contrato_em,etapa,recebido_em').order('criado_em'));
  const vs = await q(sb.from('versoes').select('projeto_id,numero,status').order('numero'));
  ULT = {}; for (const v of vs) ULT[v.projeto_id] = v.status;
  const cs = await q(sb.from('documentos').select('projeto_id,status').eq('tipo', 'contrato'));
  CONTR = {}; for (const c of cs) (CONTR[c.projeto_id] ||= []).push(c.status);
  if (!LISTA.find(x => x.id === sel)) sel = LISTA[0]?.id || null;
}
async function carregarProjeto(){
  const r = LISTA.find(x => x.id === sel); if (!r) { P = null; return; }
  const arqt = EU.papel === 'arquiteta';
  const [vs, as, ns, hs, fs, ds] = await Promise.all([
    q(sb.from('versoes').select('*').eq('projeto_id', r.id).order('numero')),
    q(sb.from('arquivos').select('*').eq('projeto_id', r.id).order('liberado_em')),
    q(sb.from('novidades').select('*').eq('projeto_id', r.id).order('criada_em')),
    q(sb.from('historico').select('*').eq('projeto_id', r.id).order('quando', {ascending:false}).order('id', {ascending:false})),
    arqt ? q(sb.from('subtarefas_feitas').select('etapa,item').eq('projeto_id', r.id)) : Promise.resolve([]),
    q(sb.from('documentos').select('*').eq('projeto_id', r.id).order('enviado_em'))
  ]);
  const arquivos = as.map(a => ({id:a.id, etapa:a.etapa-1, versao:a.versao_id, nome:a.nome, link:a.link, data:fmtD(a.liberado_em)}));
  P = {id:r.id, cliente:r.cliente_nome, email:r.cliente_email, temAcesso:!!r.cliente_id, imovel:r.imovel, tipo:r.tipo,
    escopo:{'04':[],'05':[],'06':[],'07':[], ...(r.escopo||{})}, obra:r.obra, contrato:fmtD(r.contrato_em), etapa:r.etapa-1, recebido:fmtD(r.recebido_em),
    arquivos,
    versoes: vs.map(v => ({id:v.id, titulo:v.titulo, data:fmtD(v.publicada_em), origem:v.origem, mudou:v.mudou||[], status:v.status,
      arquivos: arquivos.filter(a => a.versao === v.id).map(a => a.id),
      resp: v.resp_via ? {quem:v.resp_quem, quando: v.resp_via==='app' ? fmt(v.resp_quando) : fmtD(v.resp_quando), via:v.resp_via, obs:v.resp_obs} : null})),
    novidades: ns.map(n => ({etapa:n.etapa-1, q:fmt(n.criada_em), t:n.texto})),
    hist: hs.map(h => ({q:fmt(h.quando), t:h.texto})),
    feito: Object.fromEntries(fs.map(f => [`${f.etapa-1}|${f.item}`, 1])),
    docs: ds.map(d => ({id:d.id, tipo:d.tipo, titulo:d.titulo, nome:d.nome_arquivo, mime:d.mime, tamanho:d.tamanho, onde:d.onde, caminho:d.caminho,
      data:fmt(d.enviado_em), status:d.status, assinadoDoc:d.assinado_doc, assinadoPor:d.assinado_por, via:d.assinado_via,
      assinadoEm: d.assinado_via === 'app' ? fmt(d.assinado_em) : fmtD(d.assinado_em), tem:d.tem_assinatura, conferido:fmt(d.conferido_em)}))};
}
async function recarregar(){ await carregarLista(); await carregarProjeto(); render(); }
async function acao(fn, msgOk){
  if (ocupado) return; ocupado = true; doc.body.classList.add('carregando');
  try { await fn(); await recarregar(); if (msgOk) aviso(msgOk); }
  catch (e) { aviso(erroTexto(e), true); }
  finally { ocupado = false; doc.body.classList.remove('carregando'); }
}
function aviso(t, erro){ const el = $('aviso'); el.textContent = t; el.className = erro ? 'aviso erro' : 'aviso'; el.hidden = false; clearTimeout(aviso._t); aviso._t = setTimeout(() => { el.hidden = true; }, erro ? 9000 : 5000); }

/* ---------- Regras do caminho ---------- */
function visiveis(p){ return ETAPAS.map((e,i)=>i).filter(i => !(i===4 && !p.escopo['05'].length) && !(i===5 && !p.escopo['06'].length)); }
function proxima(p){ const v = visiveis(p); const k = v.indexOf(p.etapa); return k>=0 && k<v.length-1 ? v[k+1] : null; }
function subtarefas(p,i){ const e = ETAPAS[i]; const k = p2(i+1); return [...e.sub, ...(i>=4 ? (p.escopo[k]||[]) : []), ...e.fim]; }
const ultimaV = p => p.versoes[p.versoes.length-1];
const arq = (p,id) => p.arquivos.find(f => f.id === id);
function vez(p){ if (p.etapa >= 7) return 'fim'; if (p.etapa === 3) { const v = ultimaV(p); if (v && v.status === 'pendente') return 'cliente'; } return 'arquiteta'; }

/* ---------- Arquivos (links do Google Drive) ---------- */
function driveId(link){ const m = String(link).match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)([\w-]{20,})/) || String(link).match(/[?&]id=([\w-]{20,})/); return m ? m[1] : null; }
function imagemDe(f){
  if (!f) return '';
  if (/\.(svg|png|jpe?g|webp)$/i.test(f.link)) return `<img src="${esc(f.link)}" alt="${esc(f.nome)}" loading="lazy">`;
  const id = driveId(f.link);
  if (id) return `<img src="https://drive.google.com/thumbnail?id=${esc(id)}&amp;sz=w1600" alt="${esc(f.nome)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.closest('.img')&amp;&amp;(this.closest('.img').hidden=true)">`;
  return '';
}
const abrir = f => `<a class="btn sm" href="${esc(f.link)}" target="_blank" rel="noopener noreferrer">Abrir</a>`;
function respTexto(r){ if (!r) return ''; const via = r.via==='app' ? 'pelo app' : r.via==='Reunião' ? `na reunião, registrado pela ${esc(ARQ)}` : `pelo ${esc(r.via)}, registrado pela ${esc(ARQ)}`; return `${esc(r.quem)} em ${esc(r.quando)}, ${via}`; }
function ultimaNovidade(p){ const n = p.novidades.filter(x => x.etapa === p.etapa); return n[n.length-1]; }

/* ---------- Visão do cliente ---------- */
function statusCliente(p){
  const e = ETAPAS[p.etapa]; const nx = proxima(p); const nxNome = nx!=null ? ETAPAS[nx].c : '';
  const nov = ultimaNovidade(p);
  const novHTML = nov ? `<p><b>Última novidade (${esc(nov.q)}):</b> ${esc(nov.t)}</p>` : '';
  if (p.etapa >= 7) return `<div class="card status ok" role="status"><span class="tag">Projeto entregue</span>
      <h2>Seu projeto foi entregue</h2><p>Recebimento registrado em ${esc(p.recebido)}. As pranchas e os materiais estão em Arquivos liberados.</p>
      <div class="next"><b>O que vem depois</b>${p.obra ? `Acompanhamento de obra, contratado à parte. A ${esc(ARQ)} combina o início com você.` : 'Seguir as orientações da reunião de entrega para começar a obra.'}</div></div>`;
  if (p.etapa < 3) return `<div class="card status arquiteta" role="status"><span class="tag">Vez da arquiteta</span><h2>${esc(e.c)} em andamento</h2><p>Não há nada para você fazer agora.</p></div>`;
  if (p.etapa === 3) {
    const v = ultimaV(p);
    if (!v) return `<div class="card status arquiteta" role="status"><span class="tag">Vez da arquiteta</span>
      <h2>A ${esc(ARQ)} está preparando o layout e o 3D</h2><p>Não há nada para você fazer agora.</p>${novHTML}
      <div class="next"><b>Próximo passo</b>A ${esc(ARQ)} apresenta a proposta e publica aqui para você aprovar ou pedir ajuste.</div></div>`;
    if (v.status === 'pendente') return `<div class="card status cliente" role="status"><span class="tag">Sua vez</span>
      <h2>Aprove o ${esc(v.titulo)} ou peça um ajuste</h2>
      <p>${esc(v.origem || 'Publicado em ' + v.data)}. Veja a planta, o 3D e o que mudou, depois escolha uma das opções logo abaixo.</p>
      <div class="next"><b>O que vem depois</b>Com a sua aprovação, a ${esc(ARQ)} confirma o início de ${esc(nxNome)}.</div></div>`;
    if (v.status === 'aprovada') return `<div class="card status ok" role="status"><span class="tag">Aprovado</span>
      <h2>${esc(v.titulo)} aprovado</h2><p>Aprovado por ${respTexto(v.resp)}. Esta é a versão que vale para o projeto.</p>
      <div class="next"><b>Próximo passo</b>A ${esc(ARQ)} confirma o início de ${esc(nxNome)}. Não há nada para você fazer agora.</div></div>`;
    return `<div class="card status arquiteta" role="status"><span class="tag">Vez da arquiteta</span>
      <h2>A ${esc(ARQ)} está ajustando o ${esc(v.titulo)}</h2><p>Pedido de ajuste feito por ${respTexto(v.resp)}.</p>
      ${v.resp && v.resp.obs ? `<blockquote>${esc(v.resp.obs)}</blockquote>` : ''}
      <div class="next"><b>Próximo passo</b>Ela prepara uma nova versão e publica aqui. Não há nada para você fazer agora.</div></div>`;
  }
  const itens = p.escopo[p2(p.etapa+1)] || [];
  const corpo = p.etapa === 6
    ? `A ${esc(ARQ)} está preparando as pranchas finais${itens.length ? ', ' + esc(itens.join(' e ').toLowerCase()) : ''}. Não há nada para você fazer agora.`
    : `A ${esc(ARQ)} está preparando: ${esc(itens.join(', ').toLowerCase())}. Não há nada para você fazer agora.`;
  const prox = p.etapa === 6 ? `Na reunião de entrega, a ${esc(ARQ)} explica o material e os próximos passos antes da obra.` : `Depois vem ${esc(nxNome)}.`;
  return `<div class="card status arquiteta" role="status"><span class="tag">Vez da arquiteta</span>
    <h2>${esc(e.c)} em andamento</h2><p>${corpo}</p>${novHTML}
    <div class="next"><b>Próximo passo</b>${prox}</div></div>`;
}
function caminhoCliente(p){
  const vis = visiveis(p).filter(i => i >= 3); const k = vez(p);
  const items = vis.map((i, ix) => {
    const e = ETAPAS[i];
    const st = i < p.etapa ? 'done' : i === p.etapa ? 'now' : '';
    const lab = i < p.etapa ? 'Concluída' : i === p.etapa ? 'Em andamento' : 'A seguir';
    const n = p.arquivos.filter(f => f.etapa === i).length;
    const nArq = n ? `<span>${n} ${n>1 ? 'arquivos liberados' : 'arquivo liberado'}</span>` : '';
    let extra = '';
    if (i === p.etapa) {
      const uv = ultimaV(p);
      const passo = k==='cliente' ? 'aprovar a versão ou pedir ajuste' : p.etapa===3 && uv?.status==='aprovada' ? `${ARQ} confirma o avanço` : p.etapa===3 && uv ? `${ARQ} prepara uma nova versão` : p.etapa===3 ? `${ARQ} publica a proposta` : p.etapa===6 ? 'reunião de entrega' : `${ARQ} segue com as pranchas`;
      extra = `<div class="extra"><span>Vez de: <b>${k==='cliente' ? 'você' : esc(ARQ)}</b></span><span>Próximo passo: <b>${esc(passo)}</b></span>${nArq}</div>`;
    } else if (n) extra = `<div class="extra">${nArq}</div>`;
    return `<li class="${st}"><span class="dot">${i < p.etapa ? '✓' : ix+1}</span><div><b>${esc(e.c)}</b><small>${lab} · ${esc(e.d)}</small>${extra}</div></li>`;
  });
  const antes = `<li class="done"><span class="dot">✓</span><div><b>Primeiro contato, visita e contrato</b><small>Concluídos · contrato assinado em ${esc(p.contrato)}</small></div></li>`;
  const obra = p.obra ? `<li class="${p.etapa>=7 ? 'now' : ''}"><span class="dot">+</span><div><b>Acompanhamento de obra</b><small>Contratado à parte · começa depois da entrega</small></div></li>` : '';
  return `<ol class="steps">${antes}${items.join('')}${obra}</ol>`;
}
function arquivosHTML(p, cliente){
  const ets = [...new Set(p.arquivos.map(f => f.etapa))].sort((a,b) => a-b);
  if (!ets.length) return '<p class="note" style="margin-top:8px">Nenhum arquivo liberado ainda.</p>';
  return ets.map(i => `<p class="fgroup">${esc(cliente ? ETAPAS[i].c : num(i)+'. '+ETAPAS[i].n)}</p><ul class="files">${p.arquivos.filter(f => f.etapa === i).map(f => `<li><span>${esc(f.nome)}<br><span class="note">Liberado em ${esc(f.data)}</span></span>${abrir(f)}</li>`).join('')}</ul>`).join('');
}
const histHTML = p => p.hist.length ? `<ul class="hist">${p.hist.map(h => `<li><time>${esc(h.q)}</time>${esc(h.t)}</li>`).join('')}</ul>` : '<p class="note" style="margin-top:8px">Sem registros ainda.</p>';

/* ---------- Contratos e documentos (Storage do site ou Google Drive da arquiteta) ---------- */
const contratos = p => (p.docs||[]).filter(d => d.tipo === 'contrato');
const docsArquivo = p => (p.docs||[]).filter(d => d.tipo === 'arquivo');
const docPorId = (p,id) => (p.docs||[]).find(d => d.id === id);
const contratoPendente = p => contratos(p).find(d => d.status === 'aguardando');
function tamanhoTxt(b){ if (!b) return ''; return b >= 1048576 ? `${(b/1048576).toFixed(1).replace('.',',')} MB` : `${Math.max(1, Math.round(b/1024))} KB`; }
function nomeDoc(d){ return d.tipo === 'arquivo' ? d.nome : `${d.titulo}.pdf`.replace(/(\.pdf)+$/i, '.pdf'); }
async function funcao(acao, corpo = {}, comoArquivo = false){
  const {data} = await sb.auth.getSession();
  const token = data?.session?.access_token;
  if (!token) throw new Error('Entre de novo no site.');
  const base = cfg.url || sb.supabaseUrl || '';
  const r = await win.fetch(`${base}/functions/v1/drive`, {method:'POST',
    headers:{Authorization:`Bearer ${token}`, apikey:cfg.chave || '', 'Content-Type':'application/json'}, body: JSON.stringify({acao, ...corpo})});
  if (comoArquivo && r.ok) return r.blob();
  let j = {}; try { j = await r.json(); } catch { /* sem corpo */ }
  if (!r.ok || j.erro) throw new Error(j.erro || `Falha ao falar com o servidor (${r.status}).`);
  return j;
}
async function carregarDrive(){
  try { DRIVE = await funcao('estado'); } catch { DRIVE = {erro:true}; }
}
async function temAssinaturaDigital(file){
  try { const t = new TextDecoder('latin1').decode(await file.arrayBuffer()); return /\/ByteRange\s*\[/.test(t); } catch { return null; }
}
function extensao(nome){ const m = String(nome).toLowerCase().match(/\.([a-z0-9]{1,8})$/); return m ? '.' + m[1] : ''; }
async function subirArquivo(projeto, file, assinado){
  if (!file) throw new Error('Escolha o arquivo.');
  if (file.size > LIMITE) throw new Error('O arquivo passa de 25 MB. Reduza o tamanho ou divida em partes.');
  const id = win.crypto?.randomUUID ? win.crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2);
  const caminho = `${projeto}/${assinado ? 'assinados/' : ''}${id}${extensao(file.name)}`;
  await q(sb.storage.from('documentos').upload(caminho, file, {contentType: file.type || 'application/octet-stream', upsert:false}));
  return caminho;
}
async function levarAoDrive(ids){
  try { const r = await funcao('enviar', {ids}); return r.ok && (r.resultados||[]).every(x => x.ok); } catch { return false; }
}
async function abrirDoc(d, baixar){
  const nome = nomeDoc(d);
  const janela = baixar ? null : win.open('', '_blank');
  try {
    let url;
    if (d.onde === 'drive') url = win.URL.createObjectURL(await funcao('baixar', {id:d.id}, true));
    else url = (await q(sb.storage.from('documentos').createSignedUrl(d.caminho, 300, baixar ? {download:nome} : undefined))).signedUrl;
    if (baixar) { const a = doc.createElement('a'); a.href = url; a.download = nome; doc.body.appendChild(a); a.click(); a.remove(); }
    else if (janela) janela.location.href = url;
    else win.location.href = url;
  } catch (e) { janela && janela.close(); aviso(erroTexto(e), true); }
}
function legalHTML(){
  return `<p class="note legal">A assinatura gov.br é uma assinatura eletrônica avançada, com validade reconhecida em atos com o governo. Entre particulares, ela vale quando as partes aceitam esse meio. Antes de usar com clientes, confirme com o advogado da CM o texto do contrato e a cláusula que aceita a assinatura pelo gov.br.</p>`;
}

// Cliente: card de ação quando há contrato para assinar
function contratoClienteHTML(p, previa){
  const c = contratoPendente(p); if (!c) return '';
  return `<div class="card status cliente" role="status"><span class="tag">Sua vez</span>
    <h2>Assine o ${esc(c.titulo)} pelo gov.br</h2>
    <p>A ${esc(ARQ)} enviou o contrato em ${esc(c.data)}. São três passos.</p>
    <ol class="passos">
      <li><b>Baixe o contrato</b><div class="actions"><button class="btn" type="button" data-baixar="${esc(c.id)}">Baixar o contrato (PDF)</button></div></li>
      <li><b>Assine no gov.br</b><span>Entre com a sua conta gov.br (nível prata ou ouro), adicione o PDF, toque no lugar da assinatura, escolha Assinar digitalmente e confirme no aplicativo gov.br. Depois baixe o arquivo assinado. Não use a opção imprimir para salvar, porque ela tira a assinatura.</span>
        <div class="actions"><a class="btn primary" href="${ASSINADOR}" target="_blank" rel="noopener noreferrer">Abrir o assinador do gov.br</a></div></li>
      <li><b>Envie aqui o PDF assinado</b>
        ${previa ? '<span class="note">Aqui o cliente escolhe o arquivo e envia.</span>' : `<form id="f-assinado"><div class="field"><label for="c-assinado">Contrato assinado</label><input type="file" id="c-assinado" accept="application/pdf,.pdf">
          <small>Fica registrado o seu nome, a data e a hora do envio.</small></div>
          <div class="actions"><button class="btn dark" type="submit">Enviar contrato assinado</button></div></form>`}</li>
    </ol></div>`;
}
function itemDocCliente(d){
  return `<li><span>${esc(d.titulo)}<br><span class="note">Enviado em ${esc(d.data)}${d.tamanho ? ' · ' + tamanhoTxt(d.tamanho) : ''}</span></span>
    <span class="bts"><button class="btn sm" type="button" data-abrir="${esc(d.id)}">Abrir</button><button class="btn sm" type="button" data-baixar="${esc(d.id)}">Baixar</button></span></li>`;
}
function docsClienteHTML(p){
  const cs = contratos(p), ds = docsArquivo(p);
  if (!cs.length && !ds.length) return '<p class="note" style="margin-top:8px">Nenhum documento ainda.</p>';
  const linhaC = c => {
    const ass = c.assinadoDoc ? docPorId(p, c.assinadoDoc) : null;
    const st = c.status === 'aguardando' ? 'Aguardando a sua assinatura.'
      : c.status === 'assinado' ? `Assinado por ${esc(c.assinadoPor)} em ${esc(c.assinadoEm)}. A ${esc(ARQ)} confere a assinatura.`
      : `Assinado por ${esc(c.assinadoPor)} em ${esc(c.assinadoEm)}. Assinatura conferida pela ${esc(ARQ)}.`;
    return `<li><span>${esc(c.titulo)}<br><span class="note">${st}</span></span>
      <span class="bts"><button class="btn sm" type="button" data-abrir="${esc(c.id)}">Abrir</button>${ass ? `<button class="btn sm" type="button" data-abrir="${esc(ass.id)}">Via assinada</button>` : ''}</span></li>`;
  };
  return `${cs.length ? `<p class="fgroup">Contratos</p><ul class="files">${cs.map(linhaC).join('')}</ul>` : ''}
    ${ds.length ? `<p class="fgroup">Documentos</p><ul class="files">${ds.map(itemDocCliente).join('')}</ul>` : ''}`;
}

// Arquiteta
function driveLinhaHTML(p){
  const noSite = (p.docs||[]).filter(d => d.onde === 'site').length;
  if (!DRIVE || DRIVE.erro) return `<p class="note">Não consegui ver agora a ligação com o Google Drive. Os arquivos ficam guardados no site.</p>`;
  if (!DRIVE.configurado) return `<p class="note">Os arquivos ficam guardados no site por enquanto. Para eles irem direto para o seu Google Drive, faça a configuração abaixo uma vez só.</p>
    <details class="config"${drafts['g-id'] ? ' open' : ''}><summary>Ligar o seu Google Drive (passo a passo)</summary>
      <ol class="passos">
        <li><b>Crie o projeto no Google</b><span>Abra <a href="https://console.cloud.google.com/" target="_blank" rel="noopener noreferrer">console.cloud.google.com</a> com a conta Google onde quer guardar os arquivos e crie um projeto, por exemplo “Site CM”. É gratuito.</span></li>
        <li><b>Ative o Google Drive</b><span>Em APIs e serviços, abra Biblioteca, procure “Google Drive API” e clique em Ativar.</span></li>
        <li><b>Configure a tela de autorização</b><span>Em Google Auth Platform (ou Tela de consentimento OAuth), escolha Externo, nome “CM Arquitetura e Interiores” e o seu e-mail. Em Público, clique em Publicar app, para a ligação não expirar em 7 dias.</span></li>
        <li><b>Crie a credencial</b><span>Em Clientes (ou Credenciais), crie um cliente OAuth do tipo Aplicativo da Web. Em URIs de redirecionamento autorizados, cole este endereço:</span>
          <input type="text" readonly class="copiar" value="${esc(DRIVE.redirect || '')}" aria-label="Endereço de redirecionamento"></li>
        <li><b>Cole aqui o que o Google mostrar</b>
          <form id="f-gconfig">
            <div class="field"><label for="g-id">ID do cliente</label><input type="text" id="g-id" data-d autocomplete="off" spellcheck="false" placeholder="termina em .apps.googleusercontent.com"></div>
            <div class="field"><label for="g-sec">Chave secreta do cliente</label><input type="password" id="g-sec" autocomplete="off" spellcheck="false">
              <small>Fica guardada só no servidor do site. Ninguém vê depois de salvar.</small></div>
            <div class="actions"><button class="btn dark" type="submit">Salvar</button></div>
          </form></li>
        <li><b>Ligue o Drive</b><span>Depois de salvar, aparece o botão Ligar ao Google Drive. Escolha a conta e clique em Permitir. Se o Google avisar que o app não foi verificado, é o app da CM: clique em Avançado e continue.</span></li>
      </ol></details>`;
  if (!DRIVE.ligado) return `<p class="note">Os arquivos ficam guardados no site por enquanto. Ligue o Google Drive da CM para eles irem direto para lá.</p>
    <div class="actions"><button class="btn" type="button" id="b-drive-ligar">Ligar ao Google Drive</button></div>`;
  return `<p class="note">Ligado ao Google Drive${DRIVE.email ? ' de ' + esc(DRIVE.email) : ''}. Os arquivos vão para a pasta CM Arquitetura e Interiores (site), uma subpasta por projeto. O cliente abre pelo site, sem acesso ao seu Drive.</p>
    <div class="actions">${DRIVE.pasta ? `<a class="btn sm" href="${esc(DRIVE.pasta)}" target="_blank" rel="noopener noreferrer">Abrir pasta no Drive</a>` : ''}
    ${noSite ? `<button class="btn sm" type="button" id="b-drive-sinc">Levar ${noSite} ${noSite > 1 ? 'arquivos' : 'arquivo'} ao Drive</button>` : ''}
    <button class="btn sm" type="button" id="b-drive-desligar">Desligar o Drive</button></div>`;
}
function pillContrato(c){
  if (c.status === 'aguardando') return '<span class="pill c">Vez do cliente</span>';
  if (c.status === 'assinado') return '<span class="pill a">Conferir assinatura</span>';
  return '<span class="pill o">Conferido</span>';
}
function itemContratoArq(p, c){
  const ass = c.assinadoDoc ? docPorId(p, c.assinadoDoc) : null;
  const via = c.via === 'app' ? 'pelo app' : c.via === 'Reunião' ? 'entregue na reunião' : `chegou por ${esc(c.via)}`;
  const fora = abertoFora === c.id;
  return `<li class="doc"><div class="dh"><b>${esc(c.titulo)}</b>${pillContrato(c)}</div>
    <p class="note">Enviado em ${esc(c.data)}${c.onde === 'drive' ? ' · no Drive' : ' · no site'}</p>
    ${c.status !== 'aguardando' ? `<p>Assinado por ${esc(c.assinadoPor)} em ${esc(c.assinadoEm)}, ${via}.${c.status === 'conferido' ? ` Conferido em ${esc(c.conferido)}.` : ''}</p>` : ''}
    ${c.tem === false ? '<p class="warnmsg">O PDF devolvido parece não ter assinatura digital. Confira no validador antes de aceitar.</p>' : ''}
    <div class="actions">
      <button class="btn sm" type="button" data-abrir="${esc(c.id)}">Abrir contrato</button>
      ${ass ? `<button class="btn sm" type="button" data-abrir="${esc(ass.id)}">Abrir via assinada</button>` : ''}
      ${c.status === 'assinado' ? `<a class="btn sm" href="${VALIDADOR}" target="_blank" rel="noopener noreferrer">Validador do gov.br</a>
        <button class="btn sm primary" type="button" data-conferir="${esc(c.id)}">Marcar como conferido</button>` : ''}
      ${c.status === 'aguardando' && !fora ? `<button class="btn sm" type="button" data-fora="${esc(c.id)}">Recebi assinado por fora</button>` : ''}
    </div>
    ${c.status === 'aguardando' && fora ? `<form id="f-fora" data-contrato="${esc(c.id)}">
      <div class="field"><label for="o-arq">PDF assinado</label><input type="file" id="o-arq" accept="application/pdf,.pdf"></div>
      <fieldset><legend>Por onde chegou</legend><div class="choice">
        <label><input type="radio" name="o-via" id="o-wpp" checked>WhatsApp</label>
        <label><input type="radio" name="o-via" id="o-mail">E-mail</label>
        <label><input type="radio" name="o-via" id="o-reu">Reunião</label></div></fieldset>
      <div class="field"><label for="o-quem">Quem assinou</label><input type="text" id="o-quem" value="${esc(p.cliente)}"></div>
      <div class="field"><label for="o-data">Data</label><input type="date" id="o-data" value="${hojeISO()}"></div>
      <div class="actions"><button class="btn" type="button" id="b-fora-cancelar">Cancelar</button><button class="btn dark" type="submit">Registrar via assinada</button></div>
    </form>` : ''}
    <button class="btn link perigo" type="button" data-apagar="${esc(c.id)}">Excluir contrato</button></li>`;
}
function docsArqHTML(p){
  const cs = contratos(p), ds = docsArquivo(p);
  return `<div class="card"><h2>Contratos e documentos</h2>
    ${driveLinhaHTML(p)}
    ${cs.length ? `<p class="fgroup">Contratos</p><ul class="docs">${cs.map(c => itemContratoArq(p, c)).join('')}</ul>` : ''}
    ${ds.length ? `<p class="fgroup">Documentos</p><ul class="files">${ds.map(d => `<li><span>${esc(d.titulo)}<br><span class="note">${esc(d.data)}${d.tamanho ? ' · ' + tamanhoTxt(d.tamanho) : ''}${d.onde === 'drive' ? ' · no Drive' : ' · no site'}</span></span>
      <span class="bts"><button class="btn sm" type="button" data-abrir="${esc(d.id)}">Abrir</button><button class="btn link perigo" type="button" data-apagar="${esc(d.id)}">Excluir</button></span></li>`).join('')}</ul>` : ''}
    <h3 style="margin-top:18px">Enviar ao cliente</h3>
    <form id="f-doc">
      <fieldset><legend>O que é</legend><div class="choice">
        <label><input type="radio" name="d-tipo" id="d-contrato" checked>Contrato para assinar</label>
        <label><input type="radio" name="d-tipo" id="d-arquivo">Documento para ver</label></div></fieldset>
      <div class="field"><label for="d-titulo">Nome que o cliente vê</label><input type="text" id="d-titulo" data-d placeholder="Ex.: Contrato de prestação de serviços"></div>
      <div class="field"><label for="d-arq">Arquivo</label><input type="file" id="d-arq"><small>Contrato em PDF. Documentos podem ser PDF, imagem, planilha ou outro arquivo. Até 25 MB.</small></div>
      <div class="actions"><button class="btn dark" type="submit">Enviar ao cliente</button></div>
    </form>
    ${legalHTML()}</div>`;
}
function ligarDocs(p){
  doc.querySelectorAll('[data-abrir]').forEach(b => b.onclick = () => { const d = docPorId(p, b.dataset.abrir); d && abrirDoc(d, false); });
  doc.querySelectorAll('[data-baixar]').forEach(b => b.onclick = () => { const d = docPorId(p, b.dataset.baixar); d && abrirDoc(d, true); });
  const fa = $('f-assinado');
  if (fa) fa.onsubmit = ev => {
    ev.preventDefault(); const c = contratoPendente(p); const f = $('c-assinado').files?.[0];
    if (!f) { aviso('Escolha o PDF assinado que você baixou do gov.br.', true); return; }
    if (!/\.pdf$/i.test(f.name) && f.type !== 'application/pdf') { aviso('Envie o arquivo em PDF que o gov.br gerou.', true); return; }
    const enviar = tem => acao(async () => {
      const caminho = await subirArquivo(p.id, f, true);
      const id = await q(sb.rpc('enviar_contrato_assinado', {p_contrato:c.id, p_caminho:caminho, p_nome:f.name.toLowerCase().endsWith('.pdf') ? f.name : f.name + '.pdf', p_tamanho:f.size, p_tem_assinatura:tem}));
      await levarAoDrive([id]);
    }, `Contrato assinado enviado. A ${ARQ} vai conferir.`).then(() => win.scrollTo?.({top:0, behavior:'smooth'}));
    temAssinaturaDigital(f).then(tem => {
      if (tem === false) confirmar('Este PDF parece não ter a assinatura do gov.br', 'Confira se você baixou o arquivo depois de assinar, e não usou a opção imprimir. Se tiver certeza de que é o arquivo assinado, pode enviar assim mesmo.', 'Enviar assim mesmo', () => enviar(false));
      else enviar(tem);
    });
  };
  const fd = $('f-doc');
  if (fd) fd.onsubmit = ev => {
    ev.preventDefault(); const contrato = $('d-contrato').checked; const f = $('d-arq').files?.[0]; const titulo = $('d-titulo').value.trim();
    if (!f) { aviso('Escolha o arquivo.', true); return; }
    if (contrato && !/\.pdf$/i.test(f.name) && f.type !== 'application/pdf') { aviso('O contrato precisa ser PDF para o cliente assinar no gov.br.', true); return; }
    if (f.size > LIMITE) { aviso('O arquivo passa de 25 MB.', true); return; }
    const t = titulo || (contrato ? 'Contrato' : f.name);
    confirmar(contrato ? `Enviar o ${t} para ${p.cliente} assinar?` : `Liberar ${t} para ${p.cliente}?`,
      contrato ? `${p.cliente.split(' ')[0]} vê o contrato no app com o passo a passo para assinar pelo gov.br e devolver o PDF assinado.` : `${p.cliente.split(' ')[0]} vê e baixa o documento no app.`,
      contrato ? 'Enviar contrato' : 'Liberar documento', () => acao(async () => {
        const caminho = await subirArquivo(p.id, f, false);
        const id = await q(sb.rpc('registrar_documento', {p_projeto:p.id, p_tipo:contrato ? 'contrato' : 'arquivo', p_titulo:t, p_caminho:caminho, p_nome:f.name, p_mime:f.type || null, p_tamanho:f.size}));
        delete drafts['d-titulo'];
        if (DRIVE && DRIVE.ligado && !(await levarAoDrive([id]))) aviso('Enviado, mas ficou guardado no site: o Drive não respondeu. Use Levar ao Drive depois.', true);
      }, contrato ? 'Contrato enviado. Veja como ficou em Ver como o cliente.' : 'Documento liberado.'));
  };
  doc.querySelectorAll('[data-conferir]').forEach(b => b.onclick = () => { const c = docPorId(p, b.dataset.conferir);
    confirmar('Marcar a assinatura como conferida?', `Use depois de abrir a via assinada no validador do gov.br e ver a assinatura de ${c.assinadoPor} como válida.`, 'Marcar como conferido',
      () => acao(() => q(sb.rpc('conferir_contrato', {p_contrato:c.id})), 'Assinatura conferida.')); });
  doc.querySelectorAll('[data-fora]').forEach(b => b.onclick = () => { abertoFora = b.dataset.fora; render(); $('o-arq')?.focus(); });
  const bfc = $('b-fora-cancelar'); if (bfc) bfc.onclick = () => { abertoFora = null; render(); };
  const ff = $('f-fora');
  if (ff) ff.onsubmit = ev => {
    ev.preventDefault(); const f = $('o-arq').files?.[0]; const cid = ff.dataset.contrato;
    if (!f) { aviso('Escolha o PDF assinado.', true); return; }
    if (!/\.pdf$/i.test(f.name) && f.type !== 'application/pdf') { aviso('Envie o PDF assinado.', true); return; }
    const via = $('o-mail').checked ? 'e-mail' : $('o-reu').checked ? 'Reunião' : 'WhatsApp';
    acao(async () => {
      const tem = await temAssinaturaDigital(f);
      const caminho = await subirArquivo(p.id, f, true);
      const id = await q(sb.rpc('registrar_contrato_assinado', {p_contrato:cid, p_caminho:caminho, p_nome:f.name.toLowerCase().endsWith('.pdf') ? f.name : f.name + '.pdf', p_via:via,
        p_quem:$('o-quem').value.trim() || p.cliente, p_data:$('o-data').value || hojeISO(), p_tamanho:f.size, p_tem_assinatura:tem}));
      abertoFora = null;
      if (DRIVE && DRIVE.ligado) await levarAoDrive([id]);
    }, 'Via assinada registrada.');
  };
  doc.querySelectorAll('[data-apagar]').forEach(b => b.onclick = () => { const d = docPorId(p, b.dataset.apagar);
    confirmar(`Excluir ${d.titulo}?`, `Sai do app${d.tipo === 'contrato' ? ', junto com a via assinada' : ''}. ${d.onde === 'drive' ? 'No Google Drive, o arquivo vai para a lixeira.' : 'O arquivo é apagado do site.'} Não dá para desfazer pelo app.`, 'Excluir',
      () => acao(async () => {
        const r = await q(sb.rpc('apagar_documento', {p_id:d.id}));
        if (r.caminhos?.length) await sb.storage.from('documentos').remove(r.caminhos);
        if (r.drive_ids?.length) await funcao('lixeira', {drive_ids:r.drive_ids}).catch(() => {});
      }, 'Documento excluído.')); });
  const fg = $('f-gconfig');
  if (fg) fg.onsubmit = ev => {
    ev.preventDefault(); const id = $('g-id').value.trim(); const sec = $('g-sec').value.trim();
    if (!/\.apps\.googleusercontent\.com$/.test(id)) { aviso('O ID do cliente termina em .apps.googleusercontent.com. Confira se copiou inteiro.', true); $('g-id').focus(); return; }
    if (!sec) { aviso('Cole a chave secreta do cliente.', true); $('g-sec').focus(); return; }
    acao(async () => { await funcao('configurar', {client_id:id, client_secret:sec}); delete drafts['g-id']; await carregarDrive(); }, 'Configuração salva. Agora clique em Ligar ao Google Drive.');
  };
  doc.querySelectorAll('input.copiar').forEach(i => i.onclick = () => i.select());
  const bl = $('b-drive-ligar');
  if (bl) bl.onclick = async () => { try { const r = await funcao('ligar'); win.location.href = r.url; } catch (e) { aviso(erroTexto(e), true); } };
  const bdl = $('b-drive-desligar');
  if (bdl) bdl.onclick = () => confirmar('Desligar o Google Drive?', 'Os arquivos que já estão no Drive continuam lá, mas o cliente deixa de abrir pelo site até você ligar de novo. Os próximos envios ficam guardados no site.', 'Desligar',
    () => acao(async () => { await funcao('desligar'); await carregarDrive(); }, 'Google Drive desligado.'));
  const bs = $('b-drive-sinc');
  if (bs) bs.onclick = () => acao(async () => {
    const r = await funcao('sincronizar');
    const falhas = (r.resultados||[]).filter(x => !x.ok).length;
    if (!r.ok) throw new Error('O Google Drive não respondeu. Tente de novo mais tarde.');
    if (falhas) throw new Error(`${falhas} ${falhas > 1 ? 'arquivos não foram' : 'arquivo não foi'} para o Drive. Tente de novo mais tarde.`);
  }, 'Arquivos levados ao Google Drive.');
}

function htmlCliente(p, previa){
  const k = vez(p); const v = ultimaV(p);
  let etapaCard = '';
  if (p.etapa === 3 && v && (v.arquivos.length || v.mudou.length)) {
    etapaCard = `<div class="card">
      <div class="vhead"><h2>${esc(v.titulo)}</h2><span>Publicado em ${esc(v.data)}</span></div>
      ${v.arquivos.map(id => arq(p,id)).filter(Boolean).map(f => `<figure>${imagemDe(f) ? `<div class="img">${imagemDe(f)}</div>` : ''}<figcaption>${esc(f.nome)} · <a href="${esc(f.link)}" target="_blank" rel="noopener noreferrer">abrir em tela cheia</a></figcaption></figure>`).join('')}
      ${v.mudou.length ? `<h3 style="margin-top:16px">O que mudou nesta versão</h3><ol class="changes">${v.mudou.map((x,i) => `<li><span class="num">${i+1}</span><span>${esc(x)}</span></li>`).join('')}</ol>` : ''}
      ${k==='cliente' && !previa ? `<div class="actions">
        <button class="btn primary" type="button" id="b-aprovar">Aprovar esta versão</button>
        <button class="btn" type="button" id="b-ajuste">Pedir ajuste</button></div>
        <form id="f-ajuste" class="field" hidden>
          <label for="c-ajuste">O que você quer mudar?</label>
          <textarea id="c-ajuste" data-d placeholder="Ex.: queria a ilha um pouco menor"></textarea>
          <small>A ${esc(ARQ)} recebe o seu pedido e a vez volta para ela.</small>
          <div class="actions"><button class="btn" type="button" id="b-cancelar">Cancelar</button><button class="btn dark" type="submit">Enviar pedido de ajuste</button></div>
        </form>` : ''}
      ${k==='cliente' && previa ? '<p class="note" style="margin-top:12px">Aqui o cliente vê os botões Aprovar esta versão e Pedir ajuste.</p>' : ''}
    </div>`;
  } else if (p.etapa >= 6) {
    const fs = p.arquivos.filter(f => f.etapa === 6);
    etapaCard = `<div class="card"><h2>Pranchas e orientações</h2>
      ${fs.length ? `<ul class="files">${fs.map(f => `<li><span>${esc(f.nome)}</span>${abrir(f)}</li>`).join('')}</ul>` : `<p class="note" style="margin-top:8px">As pranchas aparecem aqui quando a ${esc(ARQ)} liberar.</p>`}
      <p style="margin-top:12px">Na reunião de entrega a ${esc(ARQ)} explica o material, os projetos complementares necessários e os próximos passos antes da obra.</p></div>`;
  }
  const varios = !previa && LISTA.length > 1 ? `<label class="sim">Projeto <select id="sel-proj">${LISTA.map(x => `<option value="${esc(x.id)}" ${x.id===p.id ? 'selected' : ''}>${esc(x.imovel)}</option>`).join('')}</select></label>` : '';
  return `
  <div class="hello"><div><p>Olá, ${esc(p.cliente.split(' ')[0])}</p><h1>${esc(p.imovel)}</h1><p>${esc(p.tipo)} · etapa atual: <b>${p.etapa>=7 ? 'Projeto entregue' : esc(ETAPAS[p.etapa].c)}</b></p></div>${varios}</div>
  <div class="grid">
    <div class="stack">${contratoClienteHTML(p, previa)}${statusCliente(p)}${etapaCard}</div>
    <div class="stack">
      <div class="card"><h2>Seu caminho</h2>${caminhoCliente(p)}</div>
      <div class="card"><h2>Contratos e documentos</h2>${docsClienteHTML(p)}</div>
      <div class="card"><h2>Arquivos liberados</h2>${arquivosHTML(p, true)}</div>
      <div class="card"><h2>Histórico</h2>${histHTML(p)}</div>
    </div>
  </div>`;
}
function renderCliente(){
  const box = $('v-cliente');
  if (!P) { box.innerHTML = `<div class="card vazio"><h2>Seu projeto ainda não aparece aqui</h2><p>A ${esc(ARQ)} liga o seu acesso ao projeto depois da assinatura do contrato. Se já assinou, fale com ela.</p></div>`; return; }
  const p = P; box.innerHTML = htmlCliente(p, false);
  const sp = $('sel-proj'); if (sp) sp.onchange = e => { sel = e.target.value; acao(async () => {}); };
  ligarDocs(p);
  if (!$('b-aprovar')) return;
  const v = ultimaV(p);
  $('b-aprovar').onclick = () => confirmar(`Aprovar o ${v.titulo}?`, 'Esta versão passa a valer para o projeto. Fica registrado o seu nome, a data e a hora da aprovação.', 'Confirmar aprovação',
    () => acao(() => q(sb.rpc('responder_versao', {p_versao:v.id, p_aprovar:true, p_obs:null})), 'Aprovação registrada.').then(() => win.scrollTo?.({top:0, behavior:'smooth'})));
  $('b-ajuste').onclick = () => { $('f-ajuste').hidden = false; $('c-ajuste').focus(); };
  $('b-cancelar').onclick = () => { $('f-ajuste').hidden = true; };
  $('f-ajuste').onsubmit = e => {
    e.preventDefault(); const obs = $('c-ajuste').value.trim();
    if (!obs) { $('c-ajuste').placeholder = 'Escreva em poucas palavras o que quer mudar'; $('c-ajuste').focus(); return; }
    delete drafts['c-ajuste'];
    acao(() => q(sb.rpc('responder_versao', {p_versao:v.id, p_aprovar:false, p_obs:obs})), `Pedido de ajuste enviado para a ${ARQ}.`).then(() => win.scrollTo?.({top:0, behavior:'smooth'}));
  };
}

/* ---------- Visão da arquiteta ---------- */
function pillDe(x){
  if ((CONTR[x.id]||[]).includes('assinado')) return '<span class="pill a">Conferir contrato</span>';
  if (x.etapa >= 8) return '<span class="pill o">Entregue</span>';
  if (x.etapa === 4 && ULT[x.id] === 'pendente') return '<span class="pill c">Vez do cliente</span>';
  if (x.etapa === 4 && ULT[x.id] === 'aprovada') return '<span class="pill a">Confirmar avanço</span>';
  return '<span class="pill a">Sua vez</span>';
}
function caminhoArq(p){
  const vis = visiveis(p);
  return `<ol class="path">${ETAPAS.map((e,i) => {
    const off = !vis.includes(i);
    const st = off ? 'off' : i === p.etapa ? 'now' : '';
    const lab = off ? 'Não contratada' : i < p.etapa ? 'Concluída' : i === p.etapa ? 'Em andamento' : 'A seguir';
    const cli = off ? 'o cliente não vê esta etapa' : i < 3 ? 'o cliente não acompanha no piloto' : `o cliente vê: ${e.c}`;
    return `<li class="${st}"><span class="n">${num(i)}</span><span>${esc(e.n)}<small>${esc(cli)}</small></span><span class="note">${lab}</span></li>`; }).join('')}
    ${p.obra ? `<li><span class="n">+</span><span>Acompanhamento de obra<small>Contratado à parte, aparece depois da entrega</small></span><span class="note">${p.etapa>=7 ? 'A combinar' : 'Depois'}</span></li>` : ''}</ol>`;
}
function escopoChecks(e0){
  return ['04','05','06','07'].map(k => `<fieldset><legend>${k}. ${esc(ETAPAS[+k-1].c)}</legend><div class="checks cols">${(ESCOPO[k]||[]).map((it,j) => `<label><input type="checkbox" id="n-${k}-${j}" ${(e0[k]||[]).includes(it) ? 'checked' : ''}>${esc(it)}</label>`).join('')}</div></fieldset>`).join('');
}
function linkCampo(id, rotulo, opcional){
  return `<div class="field"><label for="${id}">${rotulo}${opcional ? ' (opcional)' : ''}</label><input type="url" id="${id}" data-d inputmode="url" placeholder="https://drive.google.com/file/d/…"></div>`;
}
function cardAcesso(p){
  if (senhaMostrada && senhaMostrada.projeto === p.id) {
    const s = senhaMostrada;
    const msg = `Olá, ${p.cliente.split(' ')[0]}! O acompanhamento do seu projeto com a CM Arquitetura e Interiores já está no ar.\n\nEndereço: ${s.endereco}\nE-mail: ${s.email}\nSenha provisória: ${s.senha}\n\nDepois de entrar, você pode trocar a senha no botão Minha senha.`;
    return `<div class="card status ok"><span class="tag">Acesso criado</span><h2>Senha provisória: <span class="senha">${esc(s.senha)}</span></h2>
      <p>Envie ao cliente pelo WhatsApp. A senha só aparece agora; se ele perder, gere uma nova.</p>
      <div class="field"><label for="a-msg">Mensagem pronta</label><textarea id="a-msg" readonly rows="7">${esc(msg)}</textarea></div>
      <div class="actions"><button class="btn primary" type="button" id="b-copiar">Copiar mensagem</button><button class="btn" type="button" id="b-ok-senha">Já enviei</button></div></div>`;
  }
  if (p.temAcesso) return `<div class="card"><h2>Acesso do cliente</h2><p style="margin-top:6px">Login: <b>${esc(p.email)}</b></p>
      <p class="note">Se o cliente esqueceu a senha, gere uma nova e envie pelo WhatsApp.</p>
      <div class="actions"><button class="btn" type="button" id="b-nova-senha">Gerar nova senha</button></div></div>`;
  return `<div class="card"><h2>Acesso do cliente</h2><p class="note" style="margin-top:4px">O cliente ainda não tem login. Crie com o e-mail dele; o app gera uma senha provisória para você enviar pelo WhatsApp.</p>
    <form id="f-acesso"><div class="field"><label for="a-email">E-mail do cliente</label><input type="email" id="a-email" data-d autocomplete="off" value="${esc(p.email||'')}" placeholder="nome@email.com"></div>
    <div class="actions"><button class="btn dark" type="submit">Criar acesso</button></div></form></div>`;
}
function renderArquiteta(){
  const box = $('v-arquiteta');
  const lista = `<div class="card"><h2>Projetos</h2>
    ${LISTA.length ? `<ul class="list">${LISTA.map(x => `<li><button type="button" data-proj="${esc(x.id)}" aria-pressed="${x.id===sel && !novo}"><span><b>${esc(x.cliente_nome)}</b><br><span class="note">${esc(x.tipo)} · ${x.etapa>=8 ? 'entregue' : num(x.etapa-1)+'. '+esc(ETAPAS[x.etapa-1].n)}</span></span>${pillDe(x)}</button></li>`).join('')}</ul>` : '<p class="note" style="margin-top:8px">Nenhum projeto ainda.</p>'}
    <div class="actions"><button class="btn dark" type="button" id="b-novo">Novo projeto</button></div></div>`;
  if (novo || !P) {
    const tipoNovo = drafts['n-tipo'] || Object.keys(TIPOS)[0] || '';
    box.innerHTML = `<div class="hello"><div><p>Olá, ${esc(ARQ)}</p><h1>Seus projetos</h1></div><p class="note">Cada cliente vê só o próprio projeto.</p></div>
    <div class="grid arq"><div class="stack">${lista}</div><div class="stack">
    ${novo || !LISTA.length ? `<div class="card"><h2>Novo projeto</h2>
      <p class="note" style="margin-top:4px">Escolha o tipo de serviço e confira o escopo. O caminho do cliente se monta sozinho.</p>
      <form id="f-novo">
        <div class="field"><label for="n-cli">Cliente</label><input type="text" id="n-cli" data-d placeholder="Nome do cliente"></div>
        <div class="field"><label for="n-imovel">Imóvel</label><input type="text" id="n-imovel" data-d placeholder="Ex.: Apartamento 801, Edifício Aurora"></div>
        <div class="field"><label for="n-tipo">Tipo de serviço</label><select id="n-tipo">${Object.keys(TIPOS).map(t => `<option ${t===tipoNovo ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>
          <small>Cada tipo já marca um escopo sugerido. Desmarque o que não foi contratado.</small></div>
        <div id="n-escopo">${escopoChecks(TIPOS[tipoNovo] || {})}</div>
        <fieldset><legend>Fora do projeto</legend><div class="checks"><label><input type="checkbox" id="n-obra">Acompanhamento de obra contratado</label></div></fieldset>
        <div class="field"><label for="n-contrato">Contrato assinado em</label><input type="date" id="n-contrato" value="${hojeISO()}"></div>
        <p style="margin-top:14px;font-size:15px" id="n-prev"></p>
        <div class="actions">${LISTA.length ? '<button class="btn" type="button" id="b-novo-cancelar">Cancelar</button>' : ''}<button class="btn dark" type="submit">Criar projeto</button></div>
      </form></div>` : ''}</div></div>`;
    ligarComum(); if ($('f-novo')) ligarNovo(); return;
  }
  const p = P; const v = ultimaV(p); const k = vez(p); const nx = proxima(p);
  const e = p.etapa < 7 ? ETAPAS[p.etapa] : null;
  const subs = e ? subtarefas(p, p.etapa) : [];
  const bloqueado = p.etapa === 3 && !(v && v.status === 'aprovada');
  const rotAvanco = p.etapa === 6 ? 'Registrar entrega e recebimento' : `Confirmar avanço para ${nx!=null ? num(nx)+'. '+ETAPAS[nx].c : ''}`;
  box.innerHTML = `
  <div class="hello"><div><p>Olá, ${esc(ARQ)}</p><h1>Seus projetos</h1></div><p class="note">Cada cliente vê só o próprio projeto.</p></div>
  <div class="grid arq">
    <div class="stack">${lista}
      <div class="card"><h2>Caminho deste projeto</h2><p class="note" style="margin-top:4px">${esc(p.tipo)} · montado pelo escopo do contrato</p>${caminhoArq(p)}</div>
      ${cardAcesso(p)}
      <div class="card"><h2>Histórico</h2>${histHTML(p)}</div>
    </div>
    <div class="stack">
      <div class="card">
        <p class="note">${esc(p.cliente)} · ${esc(p.imovel)}</p>
        ${e ? `<h2 style="margin-top:4px">Etapa atual: ${num(p.etapa)}. ${esc(e.n)}</h2><p class="note">O cliente vê: ${esc(e.c)}</p>
        ${subs.length ? `<fieldset><legend>Subtarefas internas (o cliente não vê)</legend>
          <div class="checks done-sub">${subs.map((s,j) => `<label><input type="checkbox" data-sub="${j}" ${p.feito[`${p.etapa}|${s}`] ? 'checked' : ''}>${esc(s)}</label>`).join('')}</div></fieldset>` : ''}
        <div class="actions"><button class="btn primary" type="button" id="b-avancar" ${bloqueado ? 'disabled' : ''}>${esc(rotAvanco)}</button></div>
        ${bloqueado ? '<p class="warnmsg">Disponível depois que o cliente aprovar a versão.</p>' : ''}` : `<h2 style="margin-top:4px">Projeto entregue</h2><p>Recebimento registrado em ${esc(p.recebido)}.${p.obra ? ' Acompanhamento de obra contratado à parte.' : ''}</p>`}
      </div>
      ${e ? `<div class="card"><h2>Registrar o que aconteceu</h2>
        <p class="note" style="margin-top:4px">Aparece para o cliente como novidade da etapa ${esc(e.c)}.</p>
        <form id="f-nov">
          <div class="field"><label for="u-txt">O que aconteceu</label><textarea id="u-txt" data-d placeholder="Ex.: planta elétrica pronta, agora estou no forro"></textarea></div>
          <div class="field"><label for="u-nome">Nome do arquivo (opcional)</label><input type="text" id="u-nome" data-d placeholder="Ex.: Planta elétrica"></div>
          ${linkCampo('u-link', 'Link do arquivo no Google Drive', true)}
          <small class="dica">No Drive, compartilhe o arquivo como “Qualquer pessoa com o link pode ver”. Sem isso o cliente não consegue abrir.</small>
          <div class="actions"><button class="btn dark" type="submit">Registrar</button></div>
        </form></div>` : ''}
      ${p.etapa === 3 ? `<div class="card"><h2>Publicar versão para aprovação</h2>
        <p class="note" style="margin-top:4px">Layout e 3D da proposta. O cliente aprova ou pede ajuste.</p>
        <form id="f-pub">
          <div class="field"><label for="v-titulo">Nome da versão</label><input type="text" id="v-titulo" data-d placeholder="Layout v${p2(p.versoes.length+1)} e 3D"></div>
          ${linkCampo('v-planta', 'Link da planta de layout no Google Drive')}
          ${p.escopo['04'].length ? linkCampo('v-3d', 'Link da imagem 3D ou render no Google Drive', true) : ''}
          <small class="dica">No Drive, compartilhe como “Qualquer pessoa com o link pode ver”. Imagens (JPG ou PNG) aparecem direto na tela do cliente; PDF abre pelo botão.</small>
          <div class="field"><label for="v-mudou">O que mudou</label><textarea id="v-mudou" data-d placeholder="Uma mudança por linha"></textarea></div>
          <div class="actions"><button class="btn dark" type="submit">Publicar para o cliente</button></div>
        </form></div>` : ''}
      ${k === 'cliente' ? `<div class="card"><h2>Registrar resposta que veio por fora</h2>
        <p class="note" style="margin-top:4px">Quando o cliente respondeu na reunião ou pelo WhatsApp, para ele não precisar responder de novo.</p>
        <form id="f-reg">
          <div class="field"><label>Versão</label><p>${esc(v.titulo)}</p></div>
          <fieldset><legend>Resposta</legend><div class="choice">
            <label><input type="radio" name="r-tipo" id="r-ap" checked>Aprovou</label>
            <label><input type="radio" name="r-tipo" id="r-aj">Pediu ajuste</label></div></fieldset>
          <fieldset><legend>Por onde veio</legend><div class="choice">
            <label><input type="radio" name="r-via" id="r-reu" checked>Reunião</label>
            <label><input type="radio" name="r-via" id="r-wpp">WhatsApp</label>
            <label><input type="radio" name="r-via" id="r-tel">Telefone</label></div></fieldset>
          <div class="field"><label for="r-quem">Quem respondeu</label><input type="text" id="r-quem" value="${esc(p.cliente)}"></div>
          <div class="field"><label for="r-data">Data</label><input type="date" id="r-data" value="${hojeISO()}"></div>
          <div class="field"><label for="r-obs">Observação</label><textarea id="r-obs" data-d placeholder="Obrigatória se pediu ajuste"></textarea></div>
          <div class="actions"><button class="btn dark" type="submit">Registrar resposta</button></div>
        </form></div>` : ''}
      ${docsArqHTML(p)}
      <div class="card"><h2>Arquivos liberados</h2>${arquivosHTML(p, false)}</div>
      <div class="card"><button class="btn link perigo" type="button" id="b-excluir">Excluir este projeto</button></div>
    </div>
  </div>`;
  ligarComum(); restaurarDrafts(); ligarDocs(p);
  doc.querySelectorAll('[data-sub]').forEach(c => c.onchange = async () => {
    const item = subs[+c.dataset.sub]; const et = p.etapa + 1;
    try {
      if (c.checked) await q(sb.from('subtarefas_feitas').insert({projeto_id:p.id, etapa:et, item}));
      else await q(sb.from('subtarefas_feitas').delete().eq('projeto_id', p.id).eq('etapa', et).eq('item', item));
      if (c.checked) p.feito[`${p.etapa}|${item}`] = 1; else delete p.feito[`${p.etapa}|${item}`];
    } catch (err) { c.checked = !c.checked; aviso(erroTexto(err), true); }
  });
  const ba = $('b-avancar');
  if (ba) ba.onclick = () => {
    const ab = subs.filter(s => !p.feito[`${p.etapa}|${s}`]).length;
    const av = ab ? ` Ainda há ${ab} ${ab>1 ? 'subtarefas abertas' : 'subtarefa aberta'} nesta etapa.` : '';
    const go = () => acao(() => q(sb.rpc('avancar_etapa', {p_projeto:p.id})), p.etapa === 6 ? 'Entrega registrada.' : 'Avanço confirmado.');
    if (p.etapa === 6) confirmar('Registrar a entrega?', `O cliente passa a ver o projeto como entregue, com o recebimento registrado hoje.${av}`, 'Registrar entrega', go);
    else confirmar(`Avançar para ${ETAPAS[nx].c}?`, `O cliente passa a ver a etapa ${ETAPAS[nx].c} em andamento.${av}`, 'Confirmar avanço', go);
  };
  const fn = $('f-nov');
  if (fn) fn.onsubmit = ev => {
    ev.preventDefault(); const t = $('u-txt').value.trim(); const nome = $('u-nome').value.trim(); const link = $('u-link').value.trim();
    if (!t && !link) { $('u-txt').placeholder = 'Escreva o que aconteceu ou informe o link de um arquivo'; $('u-txt').focus(); return; }
    if (link && !/^https:\/\//i.test(link)) { aviso('O link precisa começar com https://', true); $('u-link').focus(); return; }
    acao(() => q(sb.rpc('registrar_novidade', {p_projeto:p.id, p_texto:t, p_arquivo_nome:nome || null, p_arquivo_link:link || null})), 'Registrado. Veja como ficou em Ver como o cliente.')
      .then(() => { for (const x of ['u-txt','u-nome','u-link']) delete drafts[x]; restaurarDrafts(); });
  };
  const fp = $('f-pub');
  if (fp) fp.onsubmit = ev => {
    ev.preventDefault();
    const mudou = $('v-mudou').value.split('\n').map(s => s.trim()).filter(Boolean);
    const titulo = $('v-titulo').value.trim() || `Layout v${p2(p.versoes.length+1)} e 3D`;
    const lp = $('v-planta').value.trim(); const l3 = $('v-3d')?.value.trim();
    if (!lp) { aviso('Cole o link da planta de layout.', true); $('v-planta').focus(); return; }
    if (!mudou.length) { $('v-mudou').placeholder = 'Escreva pelo menos uma mudança'; $('v-mudou').focus(); return; }
    if ([lp, l3].some(l => l && !/^https:\/\//i.test(l))) { aviso('Os links precisam começar com https://', true); return; }
    const arquivos = [{nome:`Planta de layout (${titulo})`, link:lp}]; if (l3) arquivos.push({nome:`3D (${titulo})`, link:l3});
    acao(() => q(sb.rpc('publicar_versao', {p_projeto:p.id, p_titulo:titulo, p_mudou:mudou, p_arquivos:arquivos})), `${titulo} publicado. Veja como ficou em Ver como o cliente.`)
      .then(() => { for (const x of ['v-titulo','v-mudou','v-planta','v-3d']) delete drafts[x]; restaurarDrafts(); });
  };
  const fr = $('f-reg');
  if (fr) fr.onsubmit = ev => {
    ev.preventDefault(); const aj = $('r-aj').checked; const obs = $('r-obs').value.trim();
    if (aj && !obs) { $('r-obs').placeholder = 'Escreva o ajuste que o cliente pediu'; $('r-obs').focus(); return; }
    const via = $('r-wpp').checked ? 'WhatsApp' : $('r-tel').checked ? 'telefone' : 'Reunião';
    acao(() => q(sb.rpc('registrar_resposta', {p_versao:v.id, p_aprovar:!aj, p_via:via, p_quem:$('r-quem').value.trim() || p.cliente, p_data:$('r-data').value || hojeISO(), p_obs:obs || null})), 'Resposta registrada.')
      .then(() => { delete drafts['r-obs']; });
  };
  const fa = $('f-acesso');
  if (fa) fa.onsubmit = ev => {
    ev.preventDefault(); const em = $('a-email').value.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { aviso('Confira o e-mail do cliente.', true); $('a-email').focus(); return; }
    confirmar('Criar o acesso do cliente?', `${p.cliente} vai entrar com ${em} e vai ver só este projeto.`, 'Criar acesso', () => acao(async () => {
      const s = await q(sb.rpc('criar_acesso_cliente', {p_projeto:p.id, p_email:em}));
      if (s) senhaMostrada = {projeto:p.id, senha:s, email:em.toLowerCase(), endereco:enderecoSite()};
    }, 'Acesso criado.'));
  };
  const bn = $('b-nova-senha');
  if (bn) bn.onclick = () => confirmar('Gerar nova senha?', 'A senha atual do cliente deixa de funcionar.', 'Gerar nova senha', () => acao(async () => {
    const s = await q(sb.rpc('nova_senha_cliente', {p_projeto:p.id}));
    senhaMostrada = {projeto:p.id, senha:s, email:p.email, endereco:enderecoSite()};
  }));
  const bc = $('b-copiar');
  if (bc) bc.onclick = async () => { try { await win.navigator.clipboard.writeText($('a-msg').value); aviso('Mensagem copiada. Cole no WhatsApp do cliente.'); } catch { $('a-msg').select(); aviso('Selecione o texto e copie.', true); } };
  const bo = $('b-ok-senha'); if (bo) bo.onclick = () => { senhaMostrada = null; render(); };
  $('b-excluir').onclick = () => confirmar('Excluir este projeto?', `Apaga o projeto de ${p.cliente}, com versões, arquivos, contratos e histórico. Não dá para desfazer. O login do cliente continua existindo.${(p.docs||[]).some(d => d.onde === 'drive') ? ' Os arquivos que já estão no Google Drive continuam lá.' : ''}`, 'Excluir projeto',
    () => acao(async () => {
      const cams = (p.docs||[]).map(d => d.caminho).filter(Boolean);
      await q(sb.from('projetos').delete().eq('id', p.id)); sel = null;
      if (cams.length) await sb.storage.from('documentos').remove(cams);
    }, 'Projeto excluído.'));
}
function enderecoSite(){ const o = win.location?.origin || ''; return o && !/^(file|null)/.test(o) ? `${o}/app/` : 'https://cmarquiteturaeinteriores.com.br/app/'; }
function ligarComum(){
  doc.querySelectorAll('[data-proj]').forEach(b => b.onclick = () => { sel = b.dataset.proj; novo = false; senhaMostrada = null; acao(async () => {}); });
  $('b-novo').onclick = () => { novo = true; render(); $('n-cli')?.focus(); };
}
function ligarNovo(){
  const s = $('n-tipo');
  const lerEscopo = () => { const o = {}; for (const k of ['04','05','06','07']) o[k] = (ESCOPO[k]||[]).filter((it,j) => $(`n-${k}-${j}`)?.checked); return o; };
  const prev = () => { const vis = visiveis({escopo:lerEscopo()}).filter(i => i >= 3);
    $('n-prev').innerHTML = '<b>O cliente vai ver:</b> ' + esc(vis.map(i => ETAPAS[i].c).join(' → ') + ($('n-obra').checked ? ' → Acompanhamento de obra' : '')); };
  s.onchange = () => { drafts['n-tipo'] = s.value; $('n-escopo').innerHTML = escopoChecks(TIPOS[s.value] || {}); prev(); };
  $('n-escopo').onchange = prev; $('n-obra').onchange = prev; prev();
  const bc = $('b-novo-cancelar'); if (bc) bc.onclick = () => { novo = false; render(); };
  restaurarDrafts();
  $('f-novo').onsubmit = ev => {
    ev.preventDefault(); const cli = $('n-cli').value.trim();
    if (!cli) { $('n-cli').placeholder = 'Escreva o nome do cliente'; $('n-cli').focus(); return; }
    acao(async () => {
      const id = await q(sb.rpc('criar_projeto', {p_cliente_nome:cli, p_imovel:$('n-imovel').value.trim(), p_tipo:s.value, p_escopo:lerEscopo(), p_obra:$('n-obra').checked, p_contrato:$('n-contrato').value || hojeISO(), p_cliente_email:null}));
      sel = id; novo = false; for (const x of ['n-cli','n-imovel','n-tipo']) delete drafts[x];
    }, 'Projeto criado. Agora crie o acesso do cliente.');
  };
}

/* ---------- Estrutura geral ---------- */
function confirmar(t, txt, ok, fn){ $('dlg-titulo').textContent = t; $('dlg-texto').textContent = txt; $('dlg-ok').textContent = ok; pendente = fn; $('dlg').showModal(); }
function restaurarDrafts(){ doc.querySelectorAll('[data-d]').forEach(el => { if (drafts[el.id] != null) el.value = drafts[el.id]; }); }
function render(){
  const logado = !!EU;
  $('tela-login').hidden = logado; $('tela-app').hidden = !logado; $('menu').hidden = !logado;
  if (!logado) return;
  $('quem').textContent = EU.nome.split(' ')[0];
  const arqt = EU.papel === 'arquiteta';
  $('abas').hidden = !arqt;
  if (!arqt) { $('v-arquiteta').hidden = true; $('v-cliente').hidden = false; renderCliente(); restaurarDrafts(); return; }
  const prev = aba === 'cliente';
  $('aba-painel').setAttribute('aria-current', prev ? 'false' : 'page');
  $('aba-cliente').setAttribute('aria-current', prev ? 'page' : 'false');
  $('v-arquiteta').hidden = prev; $('v-cliente').hidden = !prev;
  if (prev) { $('v-cliente').innerHTML = P ? `<p class="faixa">Prévia: é assim que ${esc(P.cliente)} vê o projeto.</p>${htmlCliente(P, true)}` : '<div class="card"><p>Escolha um projeto no painel.</p></div>'; if (P) ligarDocs(P); }
  else renderArquiteta();
}
function voltaDoGoogle(){
  const m = String(win.location?.search || '').match(/[?&]drive=(\w+)/); if (!m) return;
  const txt = {ok:'Google Drive ligado. Os próximos arquivos vão direto para lá.', cancelado:'A ligação com o Google Drive foi cancelada.', expirou:'O pedido de ligação expirou. Tente Ligar ao Google Drive de novo.', erro:'Não consegui ligar o Google Drive. Tente de novo.'}[m[1]];
  if (txt) aviso(txt, m[1] !== 'ok');
  try { win.history.replaceState(null, '', win.location.pathname); } catch { /* sem histórico */ }
}
async function entrarComSessao(session){
  if (!session) { EU = null; render(); return; }
  try {
    const perf = await q(sb.from('perfis').select('id,nome,papel').eq('id', session.user.id).maybeSingle());
    if (!perf) { EU = {nome: session.user.email || 'Cliente', papel:'cliente'}; ETAPAS = []; LISTA = []; P = null; render(); return; }
    EU = perf; if (perf.papel === 'arquiteta') ARQ = perf.nome.split(' ')[0];
    else ARQ = 'Carol'; // o cliente não lê o perfil da arquiteta
    await carregarBase();
    if (perf.papel === 'arquiteta') await carregarDrive();
    await recarregar();
    voltaDoGoogle();
  } catch (e) { aviso(erroTexto(e), true); }
}

doc.addEventListener('input', ev => { if (ev.target.hasAttribute && ev.target.hasAttribute('data-d')) drafts[ev.target.id] = ev.target.value; });
$('vw-fechar') && ($('vw-fechar').onclick = () => $('viewer').close());
$('dlg-voltar').onclick = () => { pendente = null; $('dlg').close(); };
$('dlg-ok').onclick = () => { const fn = pendente; pendente = null; $('dlg').close(); fn && fn(); };
$('aba-painel').onclick = () => { aba = 'painel'; render(); };
$('aba-cliente').onclick = () => { aba = 'cliente'; render(); win.scrollTo?.({top:0}); };
$('f-login').onsubmit = async ev => {
  ev.preventDefault(); const b = $('b-entrar'); b.disabled = true; $('login-erro').hidden = true;
  try { const {data, error} = await sb.auth.signInWithPassword({email:$('l-email').value.trim(), password:$('l-senha').value}); if (error) throw error; $('l-senha').value = ''; await entrarComSessao(data.session); }
  catch (e) { $('login-erro').textContent = erroTexto(e); $('login-erro').hidden = false; }
  finally { b.disabled = false; }
};
$('b-esqueci').onclick = () => { $('login-erro').textContent = 'Fale com a Carol pelo WhatsApp. Ela gera uma nova senha para você na hora.'; $('login-erro').hidden = false; };
$('b-sair').onclick = async () => { await sb.auth.signOut(); EU = null; P = null; LISTA = []; sel = null; drafts = {}; render(); };
$('b-senha').onclick = () => { $('s-nova').value = ''; $('s-rep').value = ''; $('s-erro').hidden = true; $('dlg-senha').showModal(); };
$('s-voltar').onclick = () => $('dlg-senha').close();
$('f-senha').onsubmit = async ev => {
  ev.preventDefault(); const a = $('s-nova').value, b = $('s-rep').value;
  const err = t => { $('s-erro').textContent = t; $('s-erro').hidden = false; };
  if (a.length < 8) return err('Use pelo menos 8 caracteres.');
  if (a !== b) return err('As duas senhas não são iguais.');
  const {error} = await sb.auth.updateUser({password:a});
  if (error) return err(erroTexto(error));
  $('dlg-senha').close(); aviso('Senha trocada.');
};

return (async () => {
  const {data} = await sb.auth.getSession();
  await entrarComSessao(data?.session || null);
  sb.auth.onAuthStateChange((evento) => { if (evento === 'SIGNED_OUT') { EU = null; render(); } });
})();
}

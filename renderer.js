// ============================================================================
// RENDERER — casca "software jurídico premium": topbar, sidebar, navegador
// central, processo em foco, ações rápidas e painel direito (Prazo/Agenda/IA).
// Toda a lógica (navegação, prazos, agenda, copiloto, lote) é reaproveitada.
// ============================================================================
const $ = (id) => document.getElementById(id);
const CFG_KEY = "pje_copiloto_cfg";

let cfg = {};
let pje = null;
let ultimoVencimento = null, ultimoPrazoLabel = "", ultimaCapa = null;
let loteWf = "extracao", loteRows = [], loteColunas = [], pararFlag = false;
const aiview = $("aiview");
function setLoading(el, on) { if (!el) return; el.classList.toggle("loading", on); el.disabled = on; }

// ---------------------------------------------------------------------------
// NAVEGADOR (abas)
// ---------------------------------------------------------------------------
const FAVORITOS = [
  { nome: "PJe 1º grau", url: "https://pje.trt4.jus.br/primeirograu/login.seam" },
  { nome: "PJe 2º grau", url: "https://pje.trt4.jus.br/segundograu/login.seam" },
  { nome: "Consulta TRT4", url: "https://pje.trt4.jus.br/consultaprocessual/" },
  { nome: "TST", url: "https://www.tst.jus.br/" },
  { nome: "TRT4", url: "https://www.trt4.jus.br/" },
  { nome: "Jusbrasil", url: "https://www.jusbrasil.com.br/" },
  { nome: "Escavador", url: "https://www.escavador.com/" },
  { nome: "DJEN", url: "https://comunica.pje.jus.br/" }
];
let tabs = [], activeTabId = null, tabSeq = 0;
const activeView = () => { const t = tabs.find((x) => x.id === activeTabId); return t ? t.el : null; };
function rebuildPje() { const v = activeView(); pje = v ? window.PJeRead.criar(v) : null; }

function renderFavoritos() {
  const bar = $("favbar"); bar.querySelectorAll(".sys").forEach((e) => e.remove());
  FAVORITOS.forEach((f) => {
    const b = document.createElement("button"); b.className = "sys";
    b.innerHTML = `<span class="dot"></span>${f.nome}`;
    b.addEventListener("click", () => navegar(f.url));
    bar.appendChild(b);
  });
}
function renderTabs() {
  const bar = $("tabbar"); bar.querySelectorAll(".tab").forEach((e) => e.remove());
  const novo = $("newTab");
  tabs.forEach((t) => {
    const el = document.createElement("div");
    el.className = "tab" + (t.id === activeTabId ? " active" : "");
    el.innerHTML = `<span class="ttl">${(t.title || "nova aba").slice(0, 24)}</span> <span class="x ic">${window.Icons.svg("x", 13)}</span>`;
    el.addEventListener("click", () => switchTab(t.id));
    el.querySelector(".x").addEventListener("click", (e) => { e.stopPropagation(); closeTab(t.id); });
    bar.insertBefore(el, novo);
  });
}
function createTab(url) {
  tabSeq++; const id = "tab" + tabSeq;
  const el = document.createElement("webview");
  el.setAttribute("partition", "persist:nav"); el.setAttribute("allowpopups", "");
  el.classList.add("hidden"); el.src = url || "https://pje.trt4.jus.br/consultaprocessual/";
  $("webviews").appendChild(el);
  const tab = { id, el, title: "Carregando…" }; tabs.push(tab);
  el.addEventListener("page-title-updated", (e) => { tab.title = e.title; renderTabs(); });
  el.addEventListener("did-start-loading", () => { if (id === activeTabId) { $("loadbar").classList.add("on"); $("reload").classList.add("reload-spin"); } });
  el.addEventListener("did-stop-loading", () => { if (id === activeTabId) { $("url").value = el.getURL(); $("loadbar").classList.remove("on"); $("reload").classList.remove("reload-spin"); } });
  el.addEventListener("did-navigate", () => { if (id === activeTabId) $("url").value = el.getURL(); });
  renderTabs(); switchTab(id); return tab;
}
function switchTab(id) {
  activeTabId = id;
  tabs.forEach((t) => t.el.classList.toggle("hidden", t.id !== id));
  const v = activeView();
  if (v) { try { $("url").value = v.getURL() || ""; } catch (e) {} v.classList.add("show-anim"); setTimeout(() => v.classList.remove("show-anim"), 280); }
  $("loadbar").classList.remove("on"); $("reload").classList.remove("reload-spin");
  renderTabs(); rebuildPje();
}
function closeTab(id) {
  const i = tabs.findIndex((t) => t.id === id); if (i === -1) return;
  tabs[i].el.remove(); tabs.splice(i, 1);
  if (activeTabId === id) { if (tabs.length) switchTab(tabs[Math.max(0, i - 1)].id); else createTab(); }
  else renderTabs();
}
function navegar(u) { if (!u) return; if (!/^https?:\/\//i.test(u)) u = "https://" + u; const v = activeView(); if (v) v.src = u; else createTab(u); }
$("go") && $("go").addEventListener("click", () => navegar($("url").value.trim()));
$("url").addEventListener("keydown", (e) => { if (e.key === "Enter") navegar($("url").value.trim()); });
$("back").addEventListener("click", () => { const v = activeView(); if (v && v.canGoBack()) v.goBack(); });
$("fwd").addEventListener("click", () => { const v = activeView(); if (v && v.canGoForward()) v.goForward(); });
$("reload").addEventListener("click", () => { const v = activeView(); if (v) v.reload(); });
$("newTab").addEventListener("click", () => createTab());
$("favStar").addEventListener("click", () => { const v = activeView(); if (!v) return; const u = v.getURL(); if (u && !FAVORITOS.some((f) => f.url === u)) { FAVORITOS.push({ nome: new URL(u).host.replace(/^www\./, ""), url: u }); renderFavoritos(); } });

// ---------------------------------------------------------------------------
// NAVEGAÇÃO DO APP (sidebar / center / painel direito)
// ---------------------------------------------------------------------------
const CENTER_SECS = ["inicio", "navegacao", "analise", "lote", "personalizar"];
const RIGHT_MAP = { prazos: "prazo", agenda: "agenda", ia: "ia" };

function setSection(sec) {
  document.querySelectorAll(".rail-btn[data-sec]").forEach((b) => b.classList.toggle("active", b.dataset.sec === sec));
  if (CENTER_SECS.includes(sec)) {
    document.querySelectorAll(".center-pane").forEach((p) => p.classList.toggle("active", p.dataset.sec === sec));
  } else if (RIGHT_MAP[sec]) {
    openRight(RIGHT_MAP[sec]);
  }
}
function openRight(rt) {
  $("app").classList.remove("panel-collapsed");
  document.querySelectorAll(".rp-tab[data-rt]").forEach((b) => b.classList.toggle("active", b.dataset.rt === rt && !b.disabled));
  document.querySelectorAll(".rp-pane").forEach((p) => p.classList.toggle("active", p.dataset.rt === rt));
}
document.querySelectorAll(".rail-btn[data-sec]").forEach((b) => b.addEventListener("click", () => setSection(b.dataset.sec)));
document.querySelectorAll("[data-sec-go]").forEach((b) => b.addEventListener("click", () => setSection(b.dataset.secGo)));
document.querySelectorAll(".rp-tab[data-rt]").forEach((b) => b.addEventListener("click", () => { if (!b.disabled) openRight(b.dataset.rt); }));
$("rpCollapse").addEventListener("click", () => $("app").classList.add("panel-collapsed"));
$("togglePanel").addEventListener("click", () => $("app").classList.toggle("panel-collapsed"));
$("topSearch").addEventListener("keydown", (e) => { if (e.key === "Enter") { setSection("navegacao"); navegar($("topSearch").value.trim()); } });

// ---------------------------------------------------------------------------
// PROCESSO EM FOCO + AÇÕES RÁPIDAS
// ---------------------------------------------------------------------------
async function capturarFoco() {
  if (!pje) { $("focoNum").textContent = "abra um processo"; return; }
  try {
    const capa = await pje.capa(); ultimaCapa = capa;
    $("focoNum").textContent = capa.numero || "—";
    if (temChave() && cfg.aiMode === "api") {
      try {
        const sys = "Extraia do texto do processo trabalhista. Responda APENAS JSON: {\"reclamante\":\"\",\"reclamada\":\"\",\"vara\":\"\"}. Se não achar, use \"\".";
        const r = await window.Agent.callAI(cfg, {}, sys, (capa.texto || "").slice(0, 3000), 300);
        const o = window.Workflows.parseJsonRobusto(r) || {};
        $("focoReclamante").textContent = o.reclamante || "—";
        $("focoReclamada").textContent = o.reclamada || "—";
        $("focoVara").textContent = o.vara || "—";
      } catch (e) {}
    }
  } catch (e) {}
}
$("acCalc").addEventListener("click", () => { openRight("prazo"); $("dataIntimacao").focus(); });
$("acCapturar").addEventListener("click", async () => { setLoading($("acCapturar"), true); try { await capturarFoco(); } finally { setLoading($("acCapturar"), false); } });
$("acAnalisar").addEventListener("click", () => { setSection("analise"); rodar("Resuma o processo destacando o essencial e os prazos.", $("acAnalisar")); });
$("acAgenda").addEventListener("click", () => openRight("agenda"));
$("acNovaAba").addEventListener("click", () => { const v = activeView(); createTab(v ? v.getURL() : undefined); });
$("verDetalhes").addEventListener("click", () => { setSection("analise"); });

// ---------------------------------------------------------------------------
// CONFIG
// ---------------------------------------------------------------------------
function carregarConfig() {
  try { cfg = JSON.parse(localStorage.getItem(CFG_KEY) || "{}"); } catch (e) { cfg = {}; }
  if (cfg.aiMode) document.querySelector(`input[name="aiMode"][value="${cfg.aiMode}"]`).checked = true;
  if (cfg.apiProvider) $("apiProvider").value = cfg.apiProvider;
  $("claudeKey").value = cfg.claudeKey || ""; $("claudeModel").value = cfg.claudeModel || "";
  $("openaiKey").value = cfg.openaiKey || ""; $("openaiModel").value = cfg.openaiModel || "";
  if (cfg.extProvider) $("extProvider").value = cfg.extProvider;
  $("resumoPrompt").value = cfg.resumoPrompt || "";
  $("advogados").value = (cfg.advogados || []).join("\n");
  $("regrasAtribuicao").value = cfg.regrasAtribuicao || "";
  $("buscaTemplate").value = cfg.buscaTemplate || "";
  $("agendaWebhook").value = cfg.agendaWebhook || "";
  $("googleClientId").value = cfg.googleClientId || "";
  $("googleClientSecret").value = cfg.googleClientSecret || "";
  $("googleLembrete").value = cfg.googleLembrete != null ? cfg.googleLembrete : 1440;
  if (cfg.googleConectado) { $("googleStatus").textContent = "Conectado"; preencherAgendasGoogle(); }
  aplicarConfigUI(); preencherAdvogados();
}
function lerConfigDaUI() {
  return {
    aiMode: document.querySelector('input[name="aiMode"]:checked').value,
    apiProvider: $("apiProvider").value,
    claudeKey: $("claudeKey").value.trim(), claudeModel: $("claudeModel").value.trim(),
    openaiKey: $("openaiKey").value.trim(), openaiModel: $("openaiModel").value.trim(),
    extProvider: $("extProvider").value, resumoPrompt: $("resumoPrompt").value.trim(),
    advogados: $("advogados").value.split("\n").map((s) => s.trim()).filter(Boolean),
    regrasAtribuicao: $("regrasAtribuicao").value.trim(), buscaTemplate: $("buscaTemplate").value.trim(),
    agendaWebhook: $("agendaWebhook").value.trim(), googleClientId: $("googleClientId").value.trim(),
    googleClientSecret: $("googleClientSecret").value.trim(), googleAgenda: $("googleAgenda").value,
    googleLembrete: parseInt($("googleLembrete").value, 10) || 0, googleConectado: cfg.googleConectado || false
  };
}
function salvarConfig() { cfg = lerConfigDaUI(); localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); preencherAdvogados(); aplicarConfigUI(); $("settingsOverlay").classList.remove("show"); }
function aplicarConfigUI() {
  const modo = document.querySelector('input[name="aiMode"]:checked').value;
  $("apiCfg").hidden = modo !== "api"; $("extCfg").hidden = modo !== "external";
  const prov = $("apiProvider").value;
  document.querySelectorAll("#apiCfg [data-prov]").forEach((d) => { d.hidden = d.getAttribute("data-prov") !== prov; });
  const ext = modo === "external"; $("extBlock").hidden = !ext;
  if (ext) { const url = (window.AIExternal.PROVIDERS[cfg.extProvider || $("extProvider").value] || {}).url; if (url && aiview.getAttribute("src") !== url) aiview.setAttribute("src", url); }
}
function preencherAdvogados() {
  const sel = $("advogado"); sel.innerHTML = "";
  (cfg.advogados && cfg.advogados.length ? cfg.advogados : ["(configure em Configurações)"]).forEach((a) => { const o = document.createElement("option"); o.textContent = a; sel.appendChild(o); });
}
function temChave() { if (cfg.aiMode === "external") return true; return cfg.apiProvider === "openai" ? !!cfg.openaiKey : !!cfg.claudeKey; }
$("openSettings").addEventListener("click", () => $("settingsOverlay").classList.add("show"));
$("closeSettings").addEventListener("click", () => $("settingsOverlay").classList.remove("show"));
$("saveSettings").addEventListener("click", salvarConfig);
$("apiProvider").addEventListener("change", aplicarConfigUI);
document.querySelectorAll('input[name="aiMode"]').forEach((r) => r.addEventListener("change", aplicarConfigUI));

// ---------------------------------------------------------------------------
// GOOGLE AGENDA
// ---------------------------------------------------------------------------
async function preencherAgendasGoogle() {
  if (!window.appAPI.googleListarAgendas) return;
  const r = await window.appAPI.googleListarAgendas();
  if (r && r.agendas) { const sel = $("googleAgenda"); sel.innerHTML = ""; r.agendas.forEach((a) => { const o = document.createElement("option"); o.value = a.id; o.textContent = a.nome; sel.appendChild(o); }); if (cfg.googleAgenda) sel.value = cfg.googleAgenda; }
}
$("btnGoogleConectar").addEventListener("click", async () => {
  const clientId = $("googleClientId").value.trim(), clientSecret = $("googleClientSecret").value.trim();
  if (!clientId || !clientSecret) { $("googleStatus").textContent = "informe Client ID e Secret"; return; }
  setLoading($("btnGoogleConectar"), true); $("googleStatus").textContent = "abrindo login do Google…";
  try {
    const r = await window.appAPI.googleConectar({ clientId, clientSecret });
    if (r && r.ok) { cfg.googleConectado = true; $("googleStatus").textContent = "Conectado"; await preencherAgendasGoogle(); }
    else { $("googleStatus").textContent = "erro: " + ((r && r.error) || "falhou"); }
  } finally { setLoading($("btnGoogleConectar"), false); }
});

// ---------------------------------------------------------------------------
// CERTIFICADO
// ---------------------------------------------------------------------------
window.appAPI.onCertRequest(({ url, list }) => {
  const cont = $("certList"); cont.innerHTML = "";
  if (!list.length) cont.innerHTML = '<p class="muted">Nenhum certificado na loja do Windows. Conecte o token / instale o A1.</p>';
  list.forEach((c) => {
    const b = document.createElement("button"); b.className = "cert";
    b.innerHTML = `<span class="sub">${c.subject}</span><span class="meta">Emissor: ${c.issuer || "—"} ${c.validade ? "• até " + c.validade : ""}</span>`;
    b.addEventListener("click", () => { window.appAPI.chooseCert(c.index); $("certOverlay").classList.remove("show"); });
    cont.appendChild(b);
  });
  $("certOverlay").classList.add("show");
});
window.appAPI.onCertChosen(() => {});

// ---------------------------------------------------------------------------
// COPILOTO (aba IA do painel direito)
// ---------------------------------------------------------------------------
function addMsg(role, text) { const d = document.createElement("div"); d.className = "msg " + role; d.textContent = text; $("chat").appendChild(d); $("chat").scrollTop = $("chat").scrollHeight; }
const copilotCtx = {
  get cfg() { return cfg; },
  onFala: (t) => addMsg("assistant", t),
  onLog: (t) => addMsg("log", t),
  fn: {
    analisar: async (numero) => {
      if (numero && cfg.buscaTemplate) { try { navegar(cfg.buscaTemplate.replace("{numero}", encodeURIComponent(numero))); await new Promise((r) => setTimeout(r, 2500)); } catch (e) {} }
      if (!pje) return "abra um processo numa aba primeiro.";
      const ctx2 = { pje, aiview, config: cfg, leituraProfunda: true, onLog: (m) => addMsg("log", m), ocr: $("ocrAtivo").checked ? (() => window.OCR.transcrever(activeView(), cfg, { paginas: 2 })) : null };
      const r = await window.Agent.executar(cfg, "Resuma o processo destacando os tópicos importantes e os prazos.", ctx2);
      try { ultimaCapa = await pje.capa(); } catch (e) {}
      return r.resultado;
    },
    lerDoc: async (nome) => {
      if (!pje) return "abra um processo primeiro.";
      const { itens } = await pje.timeline();
      const it = itens.find((x) => x.texto.toLowerCase().includes(String(nome || "").toLowerCase()));
      if (!it) return `não encontrei "${nome}" na linha do tempo.`;
      await pje.abrirItemPorIndice(it.i); const doc = await pje.docAtual(); await pje.voltar();
      return (doc.texto || "").slice(0, 4000) || "documento sem texto extraível.";
    },
    calcPrazo: (d, dias) => { const venc = window.Prazos.somarDiasUteis(new Date(d + "T00:00:00"), parseInt(dias, 10)); const f = window.Prazos.diasUteisAte(venc); const u = window.Prazos.classificarUrgencia(f); return `Vence em ${venc.toLocaleDateString("pt-BR")} (${f} dias úteis — ${u.rotulo}).`; },
    agenda: async (a) => { const proc = a.processo || (ultimaCapa && ultimaCapa.numero) || ""; const ev = { titulo: `Prazo — proc. ${proc || "?"} — Adv. ${a.advogado || "?"}`, descricao: a.descricao || "", data: a.data, advogado: a.advogado, processo: proc }; const r = await window.Agenda.lancar(cfg, ev); return r.msg || JSON.stringify(r); }
  }
};
async function enviarChat() {
  const t = $("chatInput").value.trim(); if (!t) return;
  addMsg("user", t); $("chatInput").value = "";
  setLoading($("chatSend"), true); $("chatInput").disabled = true;
  try { await window.Copilot.enviar(t, copilotCtx); } catch (e) { addMsg("assistant", "Erro: " + (e.message || e)); }
  finally { setLoading($("chatSend"), false); $("chatInput").disabled = false; $("chatInput").focus(); }
}
$("chatSend").addEventListener("click", enviarChat);
$("chatInput").addEventListener("keydown", (e) => { if (e.key === "Enter") enviarChat(); });
$("chatClear").addEventListener("click", () => { window.Copilot.reset(); $("chat").innerHTML = ""; addMsg("assistant", "Conversa limpa. Em que posso ajudar?"); });

// ---------------------------------------------------------------------------
// ANÁLISE
// ---------------------------------------------------------------------------
function log(msg, erro = false) { const d = document.createElement("div"); if (erro) d.className = "err"; d.textContent = "• " + msg; $("log").appendChild(d); $("log").scrollTop = $("log").scrollHeight; }
async function rodar(intencao, btn) {
  if (!temChave()) return log("Configure a IA em Configurações.", true);
  if (!pje) return log("Abra um processo na Navegação primeiro.", true);
  $("log").innerHTML = ""; $("resultado").textContent = "";
  const b = btn || $("analisar"); setLoading(b, true); $("analisar").disabled = $("executar").disabled = true;
  try {
    const ctx = { pje, aiview, config: cfg, leituraProfunda: $("leituraProfunda").checked, onLog: (m) => log(m), ocr: $("ocrAtivo").checked ? (() => window.OCR.transcrever(activeView(), cfg, { paginas: 2 })) : null };
    const cfgRun = Object.assign({}, cfg, { leituraProfunda: $("leituraProfunda").checked });
    const r = await window.Agent.executar(cfgRun, intencao, ctx);
    $("resultTitle").textContent = r.rotulo; $("resultado").textContent = r.resultado || "(vazio)";
    try { ultimaCapa = await pje.capa(); } catch (e) {}
  } catch (e) { log(String(e.message || e), true); }
  finally { setLoading(b, false); $("analisar").disabled = $("executar").disabled = false; }
}
$("analisar").addEventListener("click", () => rodar("Resuma o processo destacando o essencial e os prazos.", $("analisar")));
$("executar").addEventListener("click", () => { const i = $("intencao").value.trim(); if (!i) return log("Digite uma intenção.", true); rodar(i, $("executar")); });
$("copiar").addEventListener("click", async () => { await navigator.clipboard.writeText($("resultado").innerText || ""); log("Copiado."); });

// ---------------------------------------------------------------------------
// PRAZO + AGENDA + PRÓXIMOS PRAZOS
// ---------------------------------------------------------------------------
function renderProximos() {
  let arr = []; try { arr = JSON.parse(localStorage.getItem("prazosSalvos") || "[]"); } catch (e) {}
  const el = $("proximosPrazos");
  if (!arr.length) { el.innerHTML = '<div class="empty-state"><span class="ic" data-icon="calendar" data-size="24"></span><div>Nenhum prazo salvo ainda.</div></div>'; window.Icons.hydrate(el); return; }
  el.innerHTML = "";
  arr.sort((a, b) => a.dataISO.localeCompare(b.dataISO)).forEach((p) => {
    const faltam = window.Prazos.diasUteisAte(new Date(p.dataISO + "T00:00:00"));
    const d = document.createElement("div"); d.className = "prazo-item";
    d.innerHTML = `<span class="bar ${faltam <= 2 ? "fatal" : ""}"></span><div class="info"><div class="n">${p.numero || "—"}</div><div class="t">${p.label || "Prazo"}</div></div><div class="when"><div class="d">${new Date(p.dataISO + "T00:00:00").toLocaleDateString("pt-BR")}</div><div class="r">${faltam} dias</div></div>`;
    el.appendChild(d);
  });
}
function salvarPrazo(p) { let a = []; try { a = JSON.parse(localStorage.getItem("prazosSalvos") || "[]"); } catch (e) {} a.push(p); localStorage.setItem("prazosSalvos", JSON.stringify(a)); renderProximos(); }

$("calcPrazo").addEventListener("click", () => {
  const base = $("dataIntimacao").value, dias = parseInt($("diasPrazo").value, 10);
  if (!base || !dias) { $("prazoBox").hidden = true; return; }
  const tipo = $("tipoPrazo").value;
  let venc;
  if (tipo === "corridos") { venc = new Date(base + "T00:00:00"); venc.setDate(venc.getDate() + dias); }
  else venc = window.Prazos.somarDiasUteis(new Date(base + "T00:00:00"), dias);
  const faltam = window.Prazos.diasUteisAte(venc); const u = window.Prazos.classificarUrgencia(faltam);
  ultimoVencimento = venc; ultimoPrazoLabel = `Prazo (${dias} ${tipo === "corridos" ? "dias corridos" : "dias úteis"})`;
  const fatal = ["vencido", "hoje", "fatal"].includes(u.nivel);
  $("prazoBox").hidden = false; $("prazoBox").className = "prazo-result" + (fatal ? " fatal" : "");
  $("prazoBox").innerHTML = `<div class="lab">Vencimento em</div><div class="big">${venc.toLocaleDateString("pt-BR")}</div><div class="sub">${venc.toLocaleDateString("pt-BR", { weekday: "long" })} · faltam ${faltam} dia(s) — ${u.rotulo}</div>`;
  $("enviarAgenda").disabled = $("baixarIcs").disabled = $("copiarPrazo").disabled = false;
});
function eventoPrazo() {
  const proc = (ultimaCapa && ultimaCapa.numero) || "";
  return { titulo: `${ultimoPrazoLabel}${proc ? " — " + proc : ""} — Adv. ${$("advogado").value}`, descricao: `Processo: ${proc || "—"}\n${ultimoPrazoLabel}`, data: ultimoVencimento, advogado: $("advogado").value, processo: proc };
}
$("enviarAgenda").addEventListener("click", async () => {
  if (!ultimoVencimento) return;
  const r = await window.Agenda.lancar(cfg, eventoPrazo());
  $("agendaMsg").textContent = r.msg || "";
  salvarPrazo({ numero: (ultimaCapa && ultimaCapa.numero) || "", dataISO: window.Agenda.toISODate(ultimoVencimento), label: ultimoPrazoLabel + " — " + $("advogado").value });
});
$("baixarIcs").addEventListener("click", async () => { if (!ultimoVencimento) return; const r = await window.Agenda.salvarICS(eventoPrazo()); $("agendaMsg").textContent = r.ok ? ".ics salvo: " + r.path : (r.canceled ? "Cancelado." : "Erro"); });
$("copiarPrazo").addEventListener("click", async () => { if (!ultimoVencimento) return; await navigator.clipboard.writeText(`${ultimoPrazoLabel}: vence em ${ultimoVencimento.toLocaleDateString("pt-BR")}.`); $("agendaMsg").textContent = "Resumo copiado."; });

// ---------------------------------------------------------------------------
// LOTE
// ---------------------------------------------------------------------------
const CAMPO_DESC = { numero: "número CNJ", reclamante: "reclamante/polo ativo", reclamada: "reclamada/polo passivo", valorCausa: "valor da causa", orgao: "vara/órgão julgador", classe: "classe processual", fase: "fase atual", ultimoAndamento: "última movimentação com data", proximoPrazo: "prazo em aberto se houver" };
function aplicarLoteUI() { $("loteCamposBlock").style.display = loteWf === "extracao" ? "" : "none"; $("loteAviso").hidden = loteWf !== "monitor"; }
document.querySelectorAll("#loteCards .card-opt").forEach((c) => c.addEventListener("click", () => { document.querySelectorAll("#loteCards .card-opt").forEach((x) => x.classList.remove("sel")); c.classList.add("sel"); loteWf = c.dataset.wf; aplicarLoteUI(); }));
function camposSelecionados() { return [...document.querySelectorAll("#loteCamposBlock input:checked")].map((c) => ({ chave: c.value, desc: CAMPO_DESC[c.value] || c.value })); }
function loteLog(m) { const d = document.createElement("div"); d.textContent = m; $("loteLog").appendChild(d); $("loteLog").scrollTop = $("loteLog").scrollHeight; }
function renderTabela(rows, colunas) {
  const temErro = rows.some((r) => r._erro);
  const cols = colunas.concat(temErro ? [{ chave: "_erro", rotulo: "erro" }] : []);
  let html = "<table><thead><tr>" + cols.map((c) => `<th>${c.rotulo}</th>`).join("") + "</tr></thead><tbody>";
  rows.forEach((r) => {
    html += `<tr class="${r._erro ? "err" : ""}">` + cols.map((c) => {
      const v = (r[c.chave] != null ? String(r[c.chave]) : "").replace(/</g, "&lt;");
      let st = "";
      if (c.chave === "urgencia" && /VENC|FATAL|HOJE/.test(v)) st = ' style="color:#EF4444;font-weight:700"';
      else if (c.chave === "resumo") st = ' style="white-space:normal;min-width:280px;max-width:440px"';
      return `<td${st}>${v}</td>`;
    }).join("") + "</tr>";
  });
  $("loteTabela").innerHTML = html + "</tbody></table>";
}
$("pararLote").addEventListener("click", () => { pararFlag = true; $("pararLote").disabled = true; });
$("rodarLote").addEventListener("click", async () => {
  if (!temChave()) return loteLog("Configure a IA em Configurações antes de começar.");
  if (!pje) return loteLog("Abra uma aba do PJe primeiro.");
  const items = window.Orquestrador.parseItens($("loteItens").value);
  if (!items.length) return loteLog("Cole pelo menos uma URL ou número.");
  const entrada = window.Workflows.lista.find((l) => l.id === loteWf);
  const campos = loteWf === "extracao" ? camposSelecionados() : [];
  loteColunas = entrada.wf.colunas(campos);
  $("loteLog").innerHTML = ""; $("loteTabela").innerHTML = ""; loteRows = []; pararFlag = false;
  $("rodarLote").disabled = true; $("rodarLote").classList.add("loading"); $("pararLote").disabled = false; $("baixarCsv").disabled = true;
  const ctx = { config: cfg, pje, aiview, lerDocs: $("loteLerDocs").checked, onLog: loteLog };
  try {
    const res = await window.Orquestrador.rodarLote({ workflow: entrada.wf, items, campos, ctx, onLog: loteLog, onProgress: (p) => { $("loteProgresso").textContent = `Processando ${p.indice}/${p.total} — ${p.status}: ${p.item}`; }, shouldStop: () => pararFlag });
    loteRows = res.rows;
    if (loteWf === "monitor") loteRows.sort((a, b) => (a._ordem != null ? a._ordem : 99999) - (b._ordem != null ? b._ordem : 99999));
    renderTabela(loteRows, loteColunas);
    $("loteProgresso").textContent = `Pronto: ${res.resumo.ok}/${res.resumo.total} ok, ${res.resumo.falha} falha(s).`;
    $("baixarCsv").disabled = loteRows.length === 0;
  } catch (e) { loteLog("Erro: " + (e.message || e)); }
  finally { $("rodarLote").disabled = false; $("rodarLote").classList.remove("loading"); $("pararLote").disabled = true; }
});
$("baixarCsv").addEventListener("click", async () => {
  if (!loteRows.length) return;
  const headers = loteColunas.slice(); if (loteRows.some((r) => r._erro)) headers.push({ chave: "_erro", rotulo: "erro" });
  const r = await window.Planilha.baixar(headers, loteRows, "lote-processos.csv");
  $("loteProgresso").textContent = r.ok ? "Planilha salva: " + r.path : (r.canceled ? "Cancelado." : "Erro");
});

// ---------------------------------------------------------------------------
// PERSONALIZAÇÃO (barra + atalhos)
// ---------------------------------------------------------------------------
function aplicarNav() {
  const app = $("app");
  const exp = localStorage.getItem("navExpanded") === "1";
  const pos = localStorage.getItem("navPos") || "left";
  app.classList.toggle("nav-expanded", exp); app.classList.toggle("nav-right", pos === "right");
  $("navExpandedPref").checked = exp;
  const r = document.querySelector(`input[name="navPos"][value="${pos}"]`); if (r) r.checked = true;
  const wl = localStorage.getItem("webLeft") !== "0"; // padrão: web à esquerda, controles à direita
  app.classList.toggle("web-left", wl);
  $("webLeftPref").checked = wl;
}
$("railToggle").addEventListener("click", () => { const now = $("app").classList.toggle("nav-expanded"); localStorage.setItem("navExpanded", now ? "1" : "0"); $("navExpandedPref").checked = now; });
$("navExpandedPref").addEventListener("change", (e) => { $("app").classList.toggle("nav-expanded", e.target.checked); localStorage.setItem("navExpanded", e.target.checked ? "1" : "0"); });
$("webLeftPref").addEventListener("change", (e) => { $("app").classList.toggle("web-left", e.target.checked); localStorage.setItem("webLeft", e.target.checked ? "1" : "0"); });
document.querySelectorAll('input[name="navPos"]').forEach((r) => r.addEventListener("change", () => { const v = document.querySelector('input[name="navPos"]:checked').value; $("app").classList.toggle("nav-right", v === "right"); localStorage.setItem("navPos", v); }));

const ACOES = [
  { id: "inicio", nome: "Ir para Início" }, { id: "navegacao", nome: "Ir para Navegação" },
  { id: "analise", nome: "Ir para Análise" }, { id: "lote", nome: "Ir para Vários processos" },
  { id: "prazos", nome: "Abrir Prazos" }, { id: "agenda", nome: "Abrir Agenda" }, { id: "ia", nome: "Abrir IA" },
  { id: "config", nome: "Abrir Configurações" }, { id: "novaAba", nome: "Nova aba" }
];
const ATALHOS_PADRAO = { inicio: "Alt+1", navegacao: "Alt+2", analise: "Alt+3", lote: "Alt+4", prazos: "Alt+5", ia: "Alt+6", config: "Alt+0", novaAba: "Alt+T" };
let atalhos = {}, capturing = null;
function salvarAtalhos() { localStorage.setItem("atalhos", JSON.stringify(atalhos)); }
function carregarAtalhos() { try { atalhos = Object.assign({}, ATALHOS_PADRAO, JSON.parse(localStorage.getItem("atalhos") || "{}")); } catch (e) { atalhos = Object.assign({}, ATALHOS_PADRAO); } }
function comboFromEvent(e) { const p = []; if (e.ctrlKey) p.push("Ctrl"); if (e.altKey) p.push("Alt"); if (e.shiftKey) p.push("Shift"); p.push(e.key.length === 1 ? e.key.toUpperCase() : e.key); return p.join("+"); }
function executeAcao(id) { if (id === "config") return $("openSettings").click(); if (id === "novaAba") return createTab(); setSection(id); }
function renderAtalhos() {
  const cont = $("atalhosList"); cont.innerHTML = "";
  ACOES.forEach((a) => {
    const row = document.createElement("div"); row.className = "atalho-row";
    row.innerHTML = `<span class="an">${a.nome}</span><span class="ak">${atalhos[a.id] || "—"}</span>`;
    const def = document.createElement("button"); def.className = "btn btn-ghost btn-sm"; def.textContent = "Definir";
    def.addEventListener("click", () => { capturing = a.id; def.textContent = "tecle…"; });
    const clr = document.createElement("button"); clr.className = "btn btn-ghost btn-sm"; clr.textContent = "Limpar";
    clr.addEventListener("click", () => { delete atalhos[a.id]; salvarAtalhos(); renderAtalhos(); });
    row.appendChild(def); row.appendChild(clr); cont.appendChild(row);
  });
}
window.addEventListener("keydown", (e) => {
  if (capturing) { if (["Control", "Alt", "Shift", "Meta"].includes(e.key)) return; e.preventDefault(); atalhos[capturing] = comboFromEvent(e); capturing = null; salvarAtalhos(); renderAtalhos(); return; }
  if (!(e.altKey || e.ctrlKey)) return;
  const a = ACOES.find((x) => atalhos[x.id] === comboFromEvent(e));
  if (a) { e.preventDefault(); executeAcao(a.id); }
});

// ---------------------------------------------------------------------------
// REFINAMENTO: resizer do painel, responsividade, tela cheia, abrir externo
// ---------------------------------------------------------------------------
(function () {
  const rz = $("rpResizer"), panel = $("rightpanel"), app = $("app");
  const saved = parseInt(localStorage.getItem("rpWidth"), 10);
  if (saved) app.style.setProperty("--rpw", saved + "px");
  let drag = false;
  rz.addEventListener("mousedown", () => { drag = true; rz.classList.add("drag"); document.querySelectorAll("webview").forEach((w) => (w.style.pointerEvents = "none")); document.body.style.userSelect = "none"; });
  window.addEventListener("mousemove", (e) => { if (!drag) return; let w = panel.getBoundingClientRect().right - e.clientX; w = Math.max(300, Math.min(680, w)); app.style.setProperty("--rpw", w + "px"); });
  window.addEventListener("mouseup", () => { if (!drag) return; drag = false; rz.classList.remove("drag"); document.querySelectorAll("webview").forEach((w) => (w.style.pointerEvents = "")); document.body.style.userSelect = ""; localStorage.setItem("rpWidth", parseInt(getComputedStyle(panel).width, 10)); });
})();

let _narrow = false;
function checkNarrow() {
  const n = window.innerWidth < 920;
  $("app").classList.toggle("narrow", n);
  if (n && !_narrow) $("app").classList.add("panel-collapsed");
  _narrow = n;
}
window.addEventListener("resize", checkNarrow);

$("btnFull").addEventListener("click", () => $("app").classList.toggle("frame-full"));
$("btnExternal").addEventListener("click", () => { const v = activeView(); if (v && window.appAPI.openExternal) window.appAPI.openExternal(v.getURL()); });

// ---------------------------------------------------------------------------
// INIT
// ---------------------------------------------------------------------------
carregarConfig();
renderFavoritos();
aplicarLoteUI();
carregarAtalhos(); renderAtalhos(); aplicarNav();
renderProximos();
setSection("navegacao"); // estado inicial: navegação judicial (centro) ativa na barra
checkNarrow();
window.Icons.hydrate();
createTab("https://pje.trt4.jus.br/consultaprocessual/");
addMsg("assistant", "Olá! Sou o copiloto do NuFws Furtado. Diga, por exemplo: \"analise o processo aberto\" — e depois \"defina na agenda para o Dr. Fulano dia 25/06\".");

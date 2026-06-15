// ============================================================================
// AGENTE — orquestra leitura profunda + IA. MODO LEITURA (não escreve no PJe).
// executar(config, intencao, { pje, aiview, onLog }) -> { rotulo, resultado, docsLidos }
// ============================================================================

window.Agent = (function () {
  const PERSONA = `Você é um assistente jurídico especializado em DIREITO E PROCESSO DO TRABALHO no Brasil.
Escreve em português jurídico claro, organizado e direto. Baseie-se SOMENTE no conteúdo fornecido.
Quando faltar dado, escreva "não consta nos documentos lidos". Nunca garanta resultado.`;

  // Resumo padrão — limpo e enxuto (o usuário pode editar em Configurações).
  const RESUMO_PADRAO = `${PERSONA}
Produza um RESUMO claro do processo trabalhista, usando o conteúdo dos documentos lidos (não só a linha do tempo).
Use exatamente este formato, com frases curtas (sem repetir "não localizado" em excesso):

IDENTIFICAÇÃO
• Processo, partes (reclamante x reclamada), vara/órgão, valor da causa, fase atual.

OBJETO
• Pedidos principais da inicial.
• Teses centrais da defesa (contestação).

ANDAMENTO RELEVANTE
• 4 a 8 marcos em ordem cronológica, com a data.

PRAZOS / PENDÊNCIAS
• Prazos em aberto ou pendências aparentes (ou "sem prazo aberto aparente").

PONTOS DE ATENÇÃO
• Riscos e oportunidades objetivos.

Seja conciso. Não invente. Se um documento não foi lido, não afirme seu conteúdo.`;

  const SYS = {
    peticao: `${PERSONA}
Redija a MINUTA pedida pelo advogado, coerente com os documentos lidos.
Estruture: endereçamento, breve relato, FUNDAMENTAÇÃO (teses + súmulas/OJs do TST e CLT/CPC só quando seguro), PEDIDOS, fecho.
É um RASCUNHO para revisão humana. Não invente fatos nem provas.`,
    navegacao: `${PERSONA}
O advogado pediu para acessar e analisar um documento específico do processo (o conteúdo dele está abaixo).
Leia esse documento e responda objetivamente à intenção do advogado, citando trechos quando útil.`
  };

  const PRIORIDADE = [
    /peti[çc].*inicial|inicial/i,
    /contesta[çc]|defesa/i,
    /senten[çc]|ac[óo]rd/i,
    /ata.*audi|audi.*ata/i,
    /laudo|per[íi]cia/i,
    /r[ée]plica|impugna|manifesta/i,
    /despacho|decis/i
  ];

  function keyFor(c) { return c.apiProvider === "openai" ? c.openaiKey : c.claudeKey; }
  function modelFor(c) { return c.apiProvider === "openai" ? (c.openaiModel || "gpt-4o") : (c.claudeModel || "claude-opus-4-8"); }

  async function callAI(config, ctx, system, user, maxTokens) {
    if (config.aiMode === "external") {
      const prompt = (system ? system + "\n\n---\n\n" : "") + user;
      return await window.AIExternal.run(ctx.aiview, config.extProvider || "claude", prompt);
    }
    const r = await window.appAPI.aiCall({
      provider: config.apiProvider, apiKey: keyFor(config), model: modelFor(config), system, user, maxTokens
    });
    if (r.error) throw new Error(r.error);
    return r.text;
  }

  function escolherSkill(intencao) {
    const t = (intencao || "").toLowerCase();
    if (/(peti[çc]|minuta|contesta[çc]|r[ée]plica|recurso|manifest|embargos|impugna|defesa|raz[õo]es)/.test(t)) return "peticao";
    if (/(entre|abra|abrir|acesse|acessar|veja|ver |leia|ler |olhe|consulte)/.test(t)) return "navegacao";
    return "resumir";
  }

  function termoAlvo(intencao) {
    return (intencao || "")
      .toLowerCase()
      .replace(/.*\b(entre na|entre no|entre em|abra a|abra o|abra|abrir|acesse a|acesse o|acesse|acessar|veja a|veja o|veja|leia a|leia o|leia|ler|olhe a|olhe o|consulte a|consulte o|consulte|parte|aba|do processo|no processo)\b/g, " ")
      .replace(/[^\wçãáéíóúâêôõà\s]/gi, " ")
      .trim();
  }

  function docsPrioritarios(itens) {
    const escolhidos = [];
    const usados = new Set();
    for (const re of PRIORIDADE) {
      const it = itens.find((x) => re.test(x.texto) && !usados.has(x.i));
      if (it) { escolhidos.push(it); usados.add(it.i); }
      if (escolhidos.length >= 5) break;
    }
    return escolhidos;
  }

  function montarUser(capa, itens, docs, intencao) {
    const tl = itens.slice(0, 40).map((i) => "- " + i.texto).join("\n");
    const docTxt = docs.map((d) => `\n=== DOCUMENTO: ${d.titulo} ===\n${(d.texto || "").slice(0, 6000)}`).join("\n");
    return `PROCESSO
Número: ${capa.numero || "—"}
Valor da causa (detectado): ${capa.valor || "—"}
URL: ${capa.url}

TEXTO DA CAPA/TELA:
"""
${(capa.texto || "").slice(0, 3000)}
"""

LINHA DO TEMPO (itens detectados):
${tl || "—"}

CONTEÚDO DOS DOCUMENTOS LIDOS:${docTxt || "\n(nenhum documento aberto)"}

INTENÇÃO DO ADVOGADO:
${intencao || "Resuma o processo destacando o essencial."}`;
  }

  async function lerDoc(ctx, item, onLog) {
    onLog(`Abrindo e lendo: ${item.texto}…`);
    await ctx.pje.abrirItemPorIndice(item.i);
    const doc = await ctx.pje.docAtual();
    // Fallback OCR: se o texto veio curto (provável PDF/imagem) e o OCR está ativo.
    if ((!doc.texto || doc.texto.length < 200) && ctx.ocr) {
      onLog("  texto curto/PDF — tentando OCR por imagem…");
      try { const t = await ctx.ocr(); if (t && t.length > (doc.texto || "").length) doc.texto = t; }
      catch (e) { onLog("  (OCR falhou: " + e.message + ")"); }
    }
    await ctx.pje.voltar();
    return doc && doc.texto && doc.texto.length > 40 ? { titulo: item.texto, texto: doc.texto } : null;
  }

  async function executar(config, intencao, ctx) {
    const onLog = ctx.onLog || (() => {});
    onLog("Lendo a capa do processo…");
    const capa = await ctx.pje.capa();
    onLog("Lendo a linha do tempo…");
    const { itens } = await ctx.pje.timeline();

    const skill = escolherSkill(intencao);
    const docs = [];

    if (skill === "navegacao") {
      const alvo = termoAlvo(intencao);
      onLog(`Procurando "${alvo}" na linha do tempo…`);
      const item = itens.find((it) => it.texto.toLowerCase().includes(alvo.toLowerCase()));
      if (!item) throw new Error(`Não encontrei "${alvo}" na linha do tempo. Tente o nome como aparece na tela.`);
      const d = await lerDoc(ctx, item, onLog).catch((e) => { onLog(`(erro ao abrir: ${e.message})`); return null; });
      if (d) docs.push(d);
      const user = montarUser(capa, itens, docs, intencao);
      onLog("Analisando o documento com a IA…");
      const texto = await callAI(config, ctx, SYS.navegacao, user, 3072);
      onLog("Concluído.");
      return { rotulo: `Leitura: ${item.texto}`, resultado: texto, docsLidos: docs };
    }

    // resumir / petição: leitura profunda dos documentos-chave
    if (config.leituraProfunda !== false) {
      for (const it of docsPrioritarios(itens)) {
        const d = await lerDoc(ctx, it, onLog).catch((e) => { onLog(`(pulei ${it.texto}: ${e.message})`); return null; });
        if (d) docs.push(d);
      }
    }

    const system = skill === "peticao" ? SYS.peticao : (config.resumoPrompt || RESUMO_PADRAO);
    onLog(`Gerando ${skill === "peticao" ? "minuta" : "resumo"} com a IA…`);
    const user = montarUser(capa, itens, docs, intencao);
    const texto = await callAI(config, ctx, system, user, skill === "peticao" ? 4096 : 3072);
    onLog("Concluído.");
    return { rotulo: skill === "peticao" ? "Minuta" : "Resumo do processo", resultado: texto, docsLidos: docs };
  }

  return { executar, callAI, RESUMO_PADRAO, PERSONA };
})();

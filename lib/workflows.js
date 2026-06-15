// ============================================================================
// WORKFLOWS — "receitas" reutilizáveis de processo. Cada workflow define os
// campos de saída e um run(ctx, item) que produz UMA linha (objeto).
// Primeiro workflow: EXTRAÇÃO → PLANILHA (somente leitura).
// ============================================================================

window.Workflows = (function () {
  // Campos padrão da extração (chave = nome da coluna; desc orienta a IA).
  const CAMPOS_PADRAO = [
    { chave: "numero", desc: "número único do processo (CNJ)" },
    { chave: "reclamante", desc: "nome do reclamante / polo ativo" },
    { chave: "reclamada", desc: "nome da reclamada / polo passivo" },
    { chave: "orgao", desc: "vara / órgão julgador" },
    { chave: "classe", desc: "classe processual" },
    { chave: "fase", desc: "fase atual / situação" },
    { chave: "valorCausa", desc: "valor da causa" },
    { chave: "ultimoAndamento", desc: "última movimentação relevante com data" },
    { chave: "proximoPrazo", desc: "prazo em aberto, se houver (senão 'sem prazo aparente')" }
  ];

  // "chave = descrição" por linha -> [{chave, desc}]
  function parseCampos(texto) {
    if (!texto || !texto.trim()) return CAMPOS_PADRAO;
    return texto.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
      const i = l.indexOf("=");
      if (i === -1) return { chave: l.replace(/\s+/g, "_"), desc: l };
      return { chave: l.slice(0, i).trim().replace(/\s+/g, "_"), desc: l.slice(i + 1).trim() };
    });
  }

  // Extrai um objeto JSON mesmo que a IA embrulhe em texto/cercas.
  function parseJsonRobusto(texto) {
    if (!texto) return null;
    let t = texto.replace(/```json/gi, "```").replace(/```/g, "");
    const ini = t.indexOf("{"); const fim = t.lastIndexOf("}");
    if (ini === -1 || fim === -1) return null;
    try { return JSON.parse(t.slice(ini, fim + 1)); } catch (e) { return null; }
  }

  function ehUrl(s) { return /^https?:\/\//i.test(s.trim()); }

  // Navega até o processo. Aceita URL direta ou número (via template configurável).
  async function navegar(ctx, item) {
    const it = String(item).trim();
    if (ehUrl(it)) return await ctx.pje.irPara(it);
    const tpl = (ctx.config.buscaTemplate || "").trim();
    if (!tpl) throw new Error(`"${it}" não é URL e não há template de busca configurado (Configurações).`);
    return await ctx.pje.irPara(tpl.replace("{numero}", encodeURIComponent(it)));
  }

  const extracaoPlanilha = {
    nome: "Extração para planilha",
    camposPadrao: CAMPOS_PADRAO,
    usaCampos: true,
    colunas: (campos) => (campos && campos.length ? campos : CAMPOS_PADRAO).map((c) => ({ chave: c.chave, rotulo: c.chave })),

    // ctx: { config, pje, aiview, lerDocs, onLog }
    async run(ctx, item, campos) {
      const cols = campos && campos.length ? campos : CAMPOS_PADRAO;
      ctx.onLog && ctx.onLog(`Abrindo ${item}…`);
      await navegar(ctx, item);

      const capa = await ctx.pje.capa();
      const { itens } = await ctx.pje.timeline();

      let docsTxt = "";
      if (ctx.lerDocs) {
        // leitura rasa: pega o texto da própria tela (sem abrir cada doc, p/ velocidade no lote)
        docsTxt = (capa.texto || "").slice(0, 3000);
      }

      const listaCampos = cols.map((c) => `- "${c.chave}": ${c.desc}`).join("\n");
      const system = `${window.Agent.PERSONA}
Extraia os campos pedidos do processo trabalhista e responda APENAS com um objeto JSON válido,
sem texto antes/depois, sem comentários. Use exatamente estas chaves:
${listaCampos}
Se um campo não for encontrado, use "" (string vazia). Não invente.`;

      const user = `NÚMERO (detectado): ${capa.numero || "—"}
VALOR (detectado): ${capa.valor || "—"}
TEXTO DA TELA:
"""
${(capa.texto || "").slice(0, 3500)}
"""
LINHA DO TEMPO:
${itens.slice(0, 30).map((i) => "- " + i.texto).join("\n") || "—"}
${docsTxt ? "\nTRECHO ADICIONAL:\n" + docsTxt : ""}`;

      const resp = await window.Agent.callAI(ctx.config, ctx, system, user, 1200);
      const obj = parseJsonRobusto(resp) || {};
      // garante o número mesmo se a IA falhar
      if (!obj.numero && capa.numero) obj.numero = capa.numero;
      obj._origem = capa.url;
      return obj;
    }
  };

  // --------------------------------------------------------------------------
  // WORKFLOW 2: MONITOR DE PRAZOS DA CARTEIRA
  // A IA identifica intimação + tipo + prazo estimado (dias úteis); o Prazos.js
  // calcula vencimento e urgência. ATENÇÃO: prazoDias é ESTIMATIVA a confirmar.
  // --------------------------------------------------------------------------
  const COLS_MONITOR = [
    { chave: "numero", rotulo: "Processo" },
    { chave: "reclamante", rotulo: "Reclamante" },
    { chave: "dataIntimacao", rotulo: "Intimação" },
    { chave: "assunto", rotulo: "Ato/assunto" },
    { chave: "prazoDias", rotulo: "Prazo (dias úteis)" },
    { chave: "vencimento", rotulo: "Vence em" },
    { chave: "diasRestantes", rotulo: "Dias restantes" },
    { chave: "urgencia", rotulo: "Urgência" },
    { chave: "base", rotulo: "Base/observação (estimativa)" }
  ];

  const monitorPrazos = {
    nome: "Monitor de prazos da carteira",
    usaCampos: false,
    colunas: () => COLS_MONITOR,

    async run(ctx, item) {
      ctx.onLog && ctx.onLog(`Abrindo ${item}…`);
      await navegar(ctx, item);
      const capa = await ctx.pje.capa();
      const { itens } = await ctx.pje.timeline();

      const system = `${window.Agent.PERSONA}
Analise se há PRAZO PROCESSUAL EM ABERTO para a parte. Responda APENAS um JSON válido:
{"numero":"","reclamante":"","temPrazo":true|false,"dataIntimacao":"YYYY-MM-DD ou ''","assunto":"ato que abriu o prazo","prazoDias":0,"base":"explique em 1 frase"}
Regras:
- Só marque temPrazo=true se houver intimação/publicação recente AINDA sem manifestação posterior da parte. Na dúvida, temPrazo=false.
- prazoDias = ESTIMATIVA em DIAS ÚTEIS conforme o ato no processo do trabalho (ex.: recurso ordinário 8, embargos de declaração 5, manifestação 5 a 8). É só estimativa para conferência humana.
- Não invente datas; use o formato YYYY-MM-DD a partir da data que aparece nos autos.`;

      const user = `NÚMERO (detectado): ${capa.numero || "—"}
TEXTO DA TELA:
"""
${(capa.texto || "").slice(0, 3500)}
"""
LINHA DO TEMPO:
${itens.slice(0, 40).map((i) => "- " + i.texto).join("\n") || "—"}`;

      const resp = await window.Agent.callAI(ctx.config, ctx, system, user, 900);
      const o = parseJsonRobusto(resp) || {};
      const row = {
        numero: o.numero || capa.numero || item,
        reclamante: o.reclamante || "",
        assunto: o.assunto || "",
        base: o.base || "",
        _origem: capa.url,
        _ordem: 99999
      };

      if (o.temPrazo && o.dataIntimacao && o.prazoDias) {
        const dt = new Date(o.dataIntimacao + "T00:00:00");
        if (!isNaN(dt.getTime())) {
          const venc = window.Prazos.somarDiasUteis(dt, parseInt(o.prazoDias, 10));
          const faltam = window.Prazos.diasUteisAte(venc);
          const urg = window.Prazos.classificarUrgencia(faltam);
          row.dataIntimacao = o.dataIntimacao;
          row.prazoDias = o.prazoDias;
          row.vencimento = window.Prazos.iso(venc);
          row.diasRestantes = faltam;
          row.urgencia = urg.rotulo;
          row._ordem = faltam;
        } else {
          row.urgencia = "?"; row.base += " (data inválida)";
        }
      } else {
        row.urgencia = "— sem prazo aparente";
      }
      return row;
    }
  };

  // --------------------------------------------------------------------------
  // WORKFLOW 3: TRIAGEM / RESUMO EM MASSA
  // Para cada processo, um resumo curto de triagem (objeto, fase, risco/prazo).
  // Leitura rasa (tela + linha do tempo) — rápido e barato para muitos processos.
  // --------------------------------------------------------------------------
  const COLS_TRIAGEM = [
    { chave: "numero", rotulo: "Processo" },
    { chave: "reclamante", rotulo: "Reclamante" },
    { chave: "reclamada", rotulo: "Reclamada" },
    { chave: "fase", rotulo: "Fase" },
    { chave: "valorCausa", rotulo: "Valor" },
    { chave: "resumo", rotulo: "Resumo (triagem)" }
  ];

  const triagemResumo = {
    nome: "Triagem / resumo em massa",
    usaCampos: false,
    colunas: () => COLS_TRIAGEM,

    async run(ctx, item) {
      ctx.onLog && ctx.onLog(`Abrindo ${item}…`);
      await navegar(ctx, item);
      const capa = await ctx.pje.capa();
      const { itens } = await ctx.pje.timeline();

      const system = `${window.Agent.PERSONA}
Faça uma TRIAGEM do processo trabalhista. Responda APENAS um JSON válido:
{"numero":"","reclamante":"","reclamada":"","fase":"","valorCausa":"","resumo":"2 a 4 frases objetivas: objeto/pedidos, fase atual e principal risco ou prazo aparente"}
Baseie-se SOMENTE no conteúdo abaixo. Não invente; se faltar, use "".`;

      const user = `NÚMERO (detectado): ${capa.numero || "—"}
VALOR (detectado): ${capa.valor || "—"}
TEXTO DA TELA:
"""
${(capa.texto || "").slice(0, 3500)}
"""
LINHA DO TEMPO:
${itens.slice(0, 30).map((i) => "- " + i.texto).join("\n") || "—"}`;

      const resp = await window.Agent.callAI(ctx.config, ctx, system, user, 1200);
      const o = parseJsonRobusto(resp) || {};
      if (!o.numero && capa.numero) o.numero = capa.numero;
      o._origem = capa.url;
      return o;
    }
  };

  const lista = [
    { id: "extracao", rotulo: "Extração para planilha", wf: extracaoPlanilha, usaCampos: true },
    { id: "monitor", rotulo: "Monitor de prazos da carteira", wf: monitorPrazos, usaCampos: false },
    { id: "triagem", rotulo: "Triagem / resumo em massa", wf: triagemResumo, usaCampos: false }
  ];

  return { extracaoPlanilha, monitorPrazos, triagemResumo, lista, parseCampos, parseJsonRobusto, CAMPOS_PADRAO };
})();

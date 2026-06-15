// ============================================================================
// COPILOTO — chat lateral que ORQUESTRA FUNÇÕES do app (não altera código/design).
// Conversa multi-turno: a IA responde sempre em JSON {fala, acao}. Quando faltar
// algum dado para executar (ex.: o dia da agenda), ela PERGUNTA (acao=null).
// Funciona no modo API (Claude/OpenAI/local compatível com /v1).
// As funções em si são injetadas pelo renderer (ctx.fn) — o copiloto é agnóstico.
// ============================================================================

window.Copilot = (function () {
  const SISTEMA = `Você é o copiloto operacional do app "NuFws Furtado", de um escritório de advocacia TRABALHISTA (PJe TRT4).
Seu papel: ORQUESTRAR FUNÇÕES do app, tirar dúvidas e orientar o operador conforme a intenção dele. Você NÃO altera o código nem o design do app.

FUNÇÕES DISPONÍVEIS (só execute quando tiver TODOS os argumentos; se faltar algum, PERGUNTE):
- analisar_processo {numero?} — abre o processo (ou usa o que está na tela) e devolve um resumo com os tópicos importantes.
- ler_documento {nome} — abre e lê um documento específico da linha do tempo (ex.: "contestação").
- calcular_prazo {dataIntimacao:"YYYY-MM-DD", dias:int} — vencimento em dias úteis (Justiça do Trabalho).
- definir_agenda {advogado, data:"YYYY-MM-DD", processo?, descricao?} — cria o evento na agenda (Google, via integração do app).

PROTOCOLO (obrigatório): responda SEMPRE com um único objeto JSON, sem texto fora dele:
{"fala":"mensagem ao operador","acao":null}
ou
{"fala":"mensagem curta","acao":{"funcao":"definir_agenda","args":{"advogado":"...","data":"2026-06-20","processo":"...","descricao":"..."}}}

REGRAS:
- Nunca invente número de processo, nome de advogado nem data. Se o operador não informou, pergunte (acao=null).
- Para "defina na agenda para o advogado X" sem dia: pergunte "Para qual dia?" e deixe acao=null.
- Depois que uma função executar, você receberá "[RESULTADO de ...]"; então confirme ao operador de forma objetiva.
- Seja direto e em português. Oriente quando fizer sentido (ex.: alertar prazo curto).`;

  let historico = [];
  function reset() { historico = []; }

  function keyFor(c) { return c.apiProvider === "openai" ? c.openaiKey : c.claudeKey; }
  function modelFor(c) { return c.apiProvider === "openai" ? (c.openaiModel || "gpt-4o") : (c.claudeModel || "claude-opus-4-8"); }

  function parse(text) {
    const o = window.Workflows.parseJsonRobusto(text);
    if (o && (o.fala !== undefined || o.acao !== undefined)) return { fala: o.fala || "", acao: o.acao || null };
    return { fala: text, acao: null }; // se a IA não seguiu o protocolo, mostra como fala
  }

  async function executar(acao, ctx) {
    const a = acao.args || {};
    switch (acao.funcao) {
      case "analisar_processo": return await ctx.fn.analisar(a.numero);
      case "ler_documento": return await ctx.fn.lerDoc(a.nome);
      case "calcular_prazo": return ctx.fn.calcPrazo(a.dataIntimacao, a.dias);
      case "definir_agenda": return await ctx.fn.agenda(a);
      default: return "função desconhecida: " + acao.funcao;
    }
  }

  async function loop(ctx, prof) {
    if (prof > 4) return { fala: "(muitos passos seguidos — parei para evitar laço)", acao: null };

    // Anexa as regras do escritório (se cadastradas) para a IA sugerir advogado/prazo.
    const sys = SISTEMA + (ctx.cfg.regrasAtribuicao
      ? `\n\nREGRAS DO ESCRITÓRIO (use para SUGERIR advogado responsável e prazos; confirme com o operador antes de agendar):\n${ctx.cfg.regrasAtribuicao}`
      : "");

    const r = await window.appAPI.aiCall({
      provider: ctx.cfg.apiProvider, apiKey: keyFor(ctx.cfg), model: modelFor(ctx.cfg),
      system: sys, messages: historico, maxTokens: 1500
    });
    if (r.error) throw new Error(r.error);

    historico.push({ role: "assistant", content: r.text });
    const parsed = parse(r.text);
    if (parsed.fala) ctx.onFala(parsed.fala);

    if (parsed.acao && parsed.acao.funcao) {
      ctx.onLog(`▶ ${parsed.acao.funcao}(${JSON.stringify(parsed.acao.args || {})})`);
      let resultado;
      try { resultado = await executar(parsed.acao, ctx); }
      catch (e) { resultado = "ERRO: " + (e.message || e); }
      const txt = typeof resultado === "string" ? resultado : JSON.stringify(resultado);
      historico.push({ role: "user", content: `[RESULTADO de ${parsed.acao.funcao}]: ${txt.slice(0, 5000)}` });
      return await loop(ctx, prof + 1); // deixa a IA confirmar/continuar
    }
    return parsed;
  }

  // ctx: { cfg, onFala(txt), onLog(txt), fn:{analisar,lerDoc,calcPrazo,agenda} }
  async function enviar(texto, ctx) {
    if (ctx.cfg.aiMode !== "api") {
      ctx.onFala("O chat copiloto funciona no modo API. Configure uma chave em Configurações (Claude/OpenAI ou IA local compatível).");
      return;
    }
    historico.push({ role: "user", content: texto });
    return await loop(ctx, 0);
  }

  return { enviar, reset };
})();

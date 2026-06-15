// ============================================================================
// ORQUESTRADOR — motor de processos em LOTE.
// Roda um workflow sobre uma lista de itens, SEQUENCIALMENTE (uma webview só),
// com retry, parada sob demanda, progresso e trilha de auditoria.
//
// Sequencial é proposital: respeita os servidores do tribunal (ToS / rate limit)
// e evita corrida na única webview. Paralelismo (várias webviews) é evolução.
// ============================================================================

window.Orquestrador = (function () {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function comRetry(fn, tentativas, onLog) {
    let ultimoErro;
    for (let t = 1; t <= tentativas; t++) {
      try { return await fn(); }
      catch (e) {
        ultimoErro = e;
        onLog && onLog(`  tentativa ${t}/${tentativas} falhou: ${e.message}`);
        await sleep(800 * t);
      }
    }
    throw ultimoErro;
  }

  // opts: { workflow, items, campos, ctx, onProgress, onLog, shouldStop, tentativas, pausaMs }
  async function rodarLote(opts) {
    const {
      workflow, items, campos, ctx,
      onProgress = () => {}, onLog = () => {}, shouldStop = () => false,
      tentativas = 2, pausaMs = 600
    } = opts;

    const rows = [];
    const auditoria = [];
    const total = items.length;

    for (let i = 0; i < total; i++) {
      if (shouldStop()) { onLog("Lote interrompido pelo usuário."); break; }
      const item = items[i];
      onProgress({ indice: i + 1, total, item, status: "processando" });
      onLog(`(${i + 1}/${total}) ${item}`);

      const t0 = Date.now();
      try {
        const row = await comRetry(() => workflow.run(ctx, item, campos), tentativas, onLog);
        rows.push(row);
        auditoria.push({ item, ok: true, ms: Date.now() - t0 });
        onProgress({ indice: i + 1, total, item, status: "ok" });
      } catch (e) {
        const erro = String(e?.message || e);
        rows.push({ numero: item, _erro: erro }); // linha marcada como falha
        auditoria.push({ item, ok: false, erro, ms: Date.now() - t0 });
        onLog(`  falhou: ${erro}`);
        onProgress({ indice: i + 1, total, item, status: "erro" });
      }
      await sleep(pausaMs); // respiro entre processos
    }

    const oks = auditoria.filter((a) => a.ok).length;
    onLog(`Concluído: ${oks}/${total} ok, ${total - oks} com falha.`);
    return { rows, auditoria, resumo: { total, ok: oks, falha: total - oks } };
  }

  // Lê a lista colada (uma URL/número por linha), limpando vazios.
  function parseItens(texto) {
    return (texto || "").split("\n").map((l) => l.trim()).filter(Boolean);
  }

  return { rodarLote, parseItens };
})();

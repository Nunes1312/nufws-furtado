// ============================================================================
// OCR POR VISÃO — sem dependências. Tira um print da <webview> (documento/PDF)
// e manda para o modelo multimodal (Claude/GPT-4o) transcrever.
// Só funciona no MODO API (a aba externa não recebe imagem).
// ============================================================================

window.OCR = (function () {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function keyFor(c) { return c.apiProvider === "openai" ? c.openaiKey : c.claudeKey; }
  function modelFor(c) { return c.apiProvider === "openai" ? (c.openaiModel || "gpt-4o") : (c.claudeModel || "claude-opus-4-8"); }

  // view = <webview>; config = configuração da IA; opts.paginas = nº de capturas (scroll).
  async function transcrever(view, config, opts) {
    if (config.aiMode !== "api") throw new Error("OCR só no modo API (a aba externa não recebe imagem).");
    const paginas = (opts && opts.paginas) || 2;
    const partes = [];
    let anterior = "";

    for (let p = 0; p < paginas; p++) {
      let dataUrl;
      try { const img = await view.capturePage(); dataUrl = img.toDataURL(); }
      catch (e) { throw new Error("Falha ao capturar a imagem da tela: " + e.message); }

      const r = await window.appAPI.aiVision({
        provider: config.apiProvider,
        apiKey: keyFor(config),
        model: modelFor(config),
        prompt: "Transcreva FIELMENTE todo o texto jurídico visível nesta imagem, na ordem em que aparece. Responda apenas o texto, sem comentários.",
        imageDataUrl: dataUrl
      });
      if (r.error) throw new Error(r.error);
      const txt = (r.text || "").trim();

      // Se a página repetiu (fim do documento), para.
      if (txt && txt.slice(0, 120) === anterior.slice(0, 120)) break;
      if (txt) { partes.push(txt); anterior = txt; }

      if (p < paginas - 1) {
        try { await view.executeJavaScript("window.scrollBy(0, Math.round(window.innerHeight*0.92)); true", true); } catch (e) {}
        await sleep(700);
      }
    }
    return partes.join("\n");
  }

  return { transcrever };
})();

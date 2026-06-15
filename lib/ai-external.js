// ============================================================================
// IA EXTERNA (modo "sem API") — dirige uma <webview> secundária (#aiview)
// apontada para Claude.ai / ChatGPT / Gemini. Injeta o prompt, envia e lê a
// resposta. SELETORES FRÁGEIS — ajuste aqui quando os sites mudarem.
// ============================================================================

window.AIExternal = (function () {
  const PROVIDERS = {
    claude: {
      url: "https://claude.ai/new",
      selectors: {
        composer: ['div[contenteditable="true"]', ".ProseMirror"],
        send: ['button[aria-label*="Send" i]', 'button[type="submit"]'],
        message: ['[data-testid="assistant-message"]', "div.font-claude-message"]
      }
    },
    chatgpt: {
      url: "https://chatgpt.com/",
      selectors: {
        composer: ["#prompt-textarea", 'div[contenteditable="true"]', "textarea"],
        send: ['button[data-testid="send-button"]', 'button[aria-label*="Send" i]'],
        message: ['div[data-message-author-role="assistant"]', ".markdown"]
      }
    },
    gemini: {
      url: "https://gemini.google.com/app",
      selectors: {
        composer: ['rich-textarea div[contenteditable="true"]', 'div[contenteditable="true"]'],
        send: ['button[aria-label*="Enviar" i]', 'button[aria-label*="Send" i]'],
        message: ["message-content", ".model-response-text"]
      }
    }
  };

  // Função injetada na página do provedor de IA.
  async function automateChat(selectors, promptText) {
    const pick = (list) => { for (const s of list) { const el = document.querySelector(s); if (el) return el; } return null; };
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

    const composer = pick(selectors.composer);
    if (!composer) return { erro: "Campo de mensagem não encontrado (faça login na aba da IA)." };

    composer.focus();
    if (composer.tagName === "TEXTAREA") {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value").set;
      setter.call(composer, promptText);
      composer.dispatchEvent(new Event("input", { bubbles: true }));
    } else {
      composer.textContent = promptText;
      composer.dispatchEvent(new InputEvent("input", { bubbles: true }));
    }

    const antes = document.querySelectorAll(selectors.message.join(",")).length;
    await sleep(300);
    const sendBtn = pick(selectors.send);
    if (sendBtn) sendBtn.click();
    else composer.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));

    const t0 = Date.now();
    let ultimo = "", estavel = 0;
    while (Date.now() - t0 < 180000) {
      await sleep(900);
      const nodes = document.querySelectorAll(selectors.message.join(","));
      if (nodes.length <= antes) continue;
      const texto = (nodes[nodes.length - 1].innerText || "").trim();
      if (texto && texto === ultimo) { if (!estavel) estavel = Date.now(); if (Date.now() - estavel > 1800) return { texto }; }
      else { ultimo = texto; estavel = 0; }
    }
    return ultimo ? { texto: ultimo } : { erro: "Tempo esgotado esperando a resposta da IA." };
  }

  // aiview = elemento <webview> secundário já carregado no provedor.
  async function run(aiview, provider, promptText) {
    const def = PROVIDERS[provider] || PROVIDERS.claude;
    const code = `(${automateChat.toString()})(${JSON.stringify(def.selectors)}, ${JSON.stringify(promptText)})`;
    const r = await aiview.executeJavaScript(code, true);
    if (!r || r.erro) throw new Error((r && r.erro) || "Falha ao automatizar a aba da IA. Dica: use o modo API.");
    return r.texto;
  }

  return { run, PROVIDERS };
})();

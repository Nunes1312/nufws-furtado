// ============================================================================
// LEITURA DO PJe — opera sobre a <webview> que embute o PJe.
// Expõe window.PJeRead.criar(webview) → fachada com métodos assíncronos que já
// esperam o carregamento. TUDO É LEITURA/NAVEGAÇÃO (modo leitura): abrir e ler
// documentos. Não há nenhum método que escreva/protocole/assine.
// ============================================================================

window.PJeRead = (function () {
  // ---- Funções injetadas NA PÁGINA do PJe (precisam ser auto-contidas) ----

  function pageReadCapa() {
    const txt = document.body ? document.body.innerText || "" : "";
    const m = txt.match(/\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}/);
    const valor = (txt.match(/Valor da causa[:\s]*R?\$?\s*[\d.,]+/i) || [""])[0];
    return {
      numero: m ? m[0] : "",
      titulo: document.title,
      url: location.href,
      valor: valor,
      texto: txt.slice(0, 4000)
    };
  }

  function pageReadAnchors() {
    const out = [];
    document.querySelectorAll("a").forEach((a, i) => {
      const t = (a.innerText || "").trim().replace(/\s+/g, " ");
      if (t.length < 4) return;
      let href = a.getAttribute("href") || "";
      try { if (href && !/^https?:/i.test(href) && !href.startsWith("javascript")) href = new URL(href, location.href).href; } catch (e) { href = ""; }
      out.push({ i, texto: t, href: /^https?:/i.test(href) ? href : "" });
    });
    return out.slice(0, 300);
  }

  function pageClickIndex(i) {
    const a = document.querySelectorAll("a")[i];
    if (!a) return { erro: "item não encontrado" };
    a.click();
    return { ok: true };
  }

  function pageReadDoc() {
    let texto = "";
    try {
      const ifr = document.querySelector("iframe");
      if (ifr && ifr.contentDocument && ifr.contentDocument.body) texto = ifr.contentDocument.body.innerText || "";
    } catch (e) { /* iframe cross-origin: ignora */ }
    if (!texto) {
      const c = document.querySelector("#conteudo, .documento, .conteudo, main") || document.body;
      texto = (c && c.innerText) || "";
    }
    return { url: location.href, titulo: document.title, texto: texto.slice(0, 16000) };
  }

  // ---- Fábrica da fachada ligada à webview ----
  function criar(view) {
    const evalIn = (fn, ...args) =>
      view.executeJavaScript(`(${fn.toString()})(${args.map((a) => JSON.stringify(a)).join(",")})`, true);

    function esperarCarregar(timeout = 15000) {
      return new Promise((resolve) => {
        let done = false;
        const fim = () => { if (done) return; done = true; view.removeEventListener("did-stop-loading", fim); resolve(); };
        view.addEventListener("did-stop-loading", fim);
        setTimeout(fim, timeout);
      });
    }
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

    // Tipos de documento mais relevantes (para listar a linha do tempo).
    const DOC_RE = /(peti[çc]|inicial|contesta[çc]|defesa|r[ée]plica|despacho|senten[çc]|ac[óo]rd|ata|audi[êe]nc|certid|intima|notific|mandado|habilita|recurso|embargos|laudo|per[íi]cia|decis|impugna|manifesta)/i;

    return {
      async capa() { return await evalIn(pageReadCapa); },

      // Lista de itens da linha do tempo (filtra âncoras que parecem documentos).
      async timeline() {
        const todos = await evalIn(pageReadAnchors);
        const docs = todos.filter((a) => DOC_RE.test(a.texto));
        return { itens: docs.length ? docs : todos, todos };
      },

      // Abre um documento pelo índice da âncora (clica) e espera carregar.
      async abrirItemPorIndice(i) {
        const r = await evalIn(pageClickIndex, i);
        if (r && r.erro) throw new Error(r.erro);
        await esperarCarregar();
        await sleep(800);
        return true;
      },

      async irPara(href) {
        view.loadURL(href);
        await esperarCarregar();
        await sleep(600);
        return true;
      },

      async docAtual() { return await evalIn(pageReadDoc); },

      async voltar() {
        if (view.canGoBack()) { view.goBack(); await esperarCarregar(); await sleep(400); }
      }
    };
  }

  return { criar };
})();

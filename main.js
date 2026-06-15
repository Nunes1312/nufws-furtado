// ============================================================================
// MARCO 1 — App Electron mínimo para VALIDAR O LOGIN no PJe TRT4.
// Embute o PJe e trata:
//   - login por CERTIFICADO digital (evento select-client-certificate)
//   - login GOV.BR (web; só precisa permitir as navegações/popups)
//   - convivência com o PJeOffice (serviço local em localhost, cert self-signed)
// Ainda SEM o "cérebro" (IA/leitura) — só provar que você entra.
// ============================================================================

const { app, BrowserWindow, ipcMain, dialog, shell } = require("electron");
const path = require("path");
const fs = require("fs");
const http = require("http");

let authWin = null;
const tokensPath = () => path.join(app.getPath("userData"), "google-tokens.json");
function salvarTokens(t) { try { fs.writeFileSync(tokensPath(), JSON.stringify(t), "utf8"); } catch (e) {} }
function lerTokens() { try { return JSON.parse(fs.readFileSync(tokensPath(), "utf8")); } catch (e) { return null; } }

let win = null;

// Guardamos a lista de certificados e o callback do Electron enquanto o usuário
// escolhe qual certificado usar no modal do renderer.
let pendingCertCallback = null;
let pendingCertList = null;

function createWindow() {
  // Tela de abertura (splash) elegante enquanto o app carrega.
  let splash = new BrowserWindow({
    width: 460, height: 300, frame: false, transparent: true, resizable: false,
    alwaysOnTop: true, skipTaskbar: true, center: true,
    webPreferences: { contextIsolation: true }
  });
  splash.loadFile("splash.html");

  win = new BrowserWindow({
    width: 1320,
    height: 880,
    minWidth: 940,
    minHeight: 640,
    show: false,
    title: "NuFws Furtado",
    icon: path.join(__dirname, "assets", "icon.png"),
    backgroundColor: "#050608",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      webviewTag: true,          // habilita <webview> que embute o PJe
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });
  win.loadFile("index.html");
  win.once("ready-to-show", () => {
    win.show();
    if (splash && !splash.isDestroyed()) splash.close();
    splash = null;
  });
}

// ----- LOGIN POR CERTIFICADO -------------------------------------------------
// Disparado quando o servidor do PJe pede um certificado de cliente.
// No Windows, os certificados do token A3/A1 vêm da loja do sistema.
app.on("select-client-certificate", (event, _webContents, url, list, callback) => {
  event.preventDefault();
  pendingCertCallback = callback;
  pendingCertList = list;

  const enxuta = list.map((c, i) => ({
    index: i,
    subject: c.subjectName || (c.subject && c.subject.commonName) || "Certificado",
    issuer: c.issuerName || (c.issuer && c.issuer.commonName) || "",
    validade: c.validExpiry || ""
  }));

  // Manda a lista pro renderer mostrar o seletor. Só chamamos o callback do
  // Electron quando o usuário escolher (ipc "cert-choice").
  if (win) win.webContents.send("cert-request", { url, list: enxuta });
});

ipcMain.on("cert-choice", (_e, index) => {
  if (pendingCertCallback && pendingCertList && pendingCertList[index]) {
    pendingCertCallback(pendingCertList[index]);
    if (win) win.webContents.send("cert-chosen", { ok: true, index });
  }
  pendingCertCallback = null;
  pendingCertList = null;
});

// ----- IA: chamada de API feita NO MAIN (Node, sem CORS) ---------------------
// O renderer manda o pedido; aqui fazemos o fetch e devolvemos o texto.
ipcMain.handle("ai-call", async (_e, payload) => {
  const { provider, apiKey, model, system, user, maxTokens } = payload || {};
  // Aceita uma conversa multi-turno (messages) OU um único user.
  const conversa = Array.isArray(payload?.messages) && payload.messages.length
    ? payload.messages
    : [{ role: "user", content: user }];
  try {
    if (provider === "openai") {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${apiKey}` },
        body: JSON.stringify({
          model: model || "gpt-4o",
          messages: [
            ...(system ? [{ role: "system", content: system }] : []),
            ...conversa
          ]
        })
      });
      if (!res.ok) throw new Error(`OpenAI ${res.status}: ${await res.text()}`);
      const json = await res.json();
      return { text: json.choices?.[0]?.message?.content?.trim() || "" };
    }

    // padrão: Claude (Anthropic)
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01"
      },
      body: JSON.stringify({
        model: model || "claude-opus-4-8",
        max_tokens: maxTokens || 3072,
        system: system || undefined,
        messages: conversa
      })
    });
    if (!res.ok) throw new Error(`Claude ${res.status}: ${await res.text()}`);
    const json = await res.json();
    return { text: (json.content || []).map((b) => b.text || "").join("\n").trim() };
  } catch (err) {
    return { error: String(err?.message || err) };
  }
});

// ----- IA VISÃO (OCR): manda uma imagem do documento p/ o modelo multimodal --
ipcMain.handle("ai-vision", async (_e, payload) => {
  const { provider, apiKey, model, prompt, imageDataUrl } = payload || {};
  try {
    if (provider === "openai") {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${apiKey}` },
        body: JSON.stringify({
          model: model || "gpt-4o",
          messages: [{
            role: "user",
            content: [
              { type: "text", text: prompt },
              { type: "image_url", image_url: { url: imageDataUrl } }
            ]
          }]
        })
      });
      if (!res.ok) throw new Error(`OpenAI vision ${res.status}: ${await res.text()}`);
      const json = await res.json();
      return { text: json.choices?.[0]?.message?.content?.trim() || "" };
    }

    // Claude (Anthropic) — bloco de imagem base64
    const base64 = String(imageDataUrl).split(",")[1] || "";
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: model || "claude-opus-4-8",
        max_tokens: 4096,
        messages: [{
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: "image/png", data: base64 } },
            { type: "text", text: prompt }
          ]
        }]
      })
    });
    if (!res.ok) throw new Error(`Claude vision ${res.status}: ${await res.text()}`);
    const json = await res.json();
    return { text: (json.content || []).map((b) => b.text || "").join("\n").trim() };
  } catch (err) {
    return { error: String(err?.message || err) };
  }
});

// ----- AGENDA na nuvem: POST para um webhook configurável --------------------
// O usuário liga a agenda dele depois (URL nas configurações).
ipcMain.handle("agenda-send", async (_e, { webhookUrl, event }) => {
  try {
    if (!webhookUrl) return { error: "Sem URL de webhook configurada." };
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(event)
    });
    return { ok: res.ok, status: res.status, body: await res.text() };
  } catch (err) {
    return { error: String(err?.message || err) };
  }
});

// ----- Salvar arquivo .ics (importável em qualquer agenda) -------------------
ipcMain.handle("save-ics", async (_e, { ics, filename }) => {
  try {
    const { canceled, filePath } = await dialog.showSaveDialog(win, {
      title: "Salvar evento para a agenda",
      defaultPath: filename || "prazo.ics",
      filters: [{ name: "iCalendar", extensions: ["ics"] }]
    });
    if (canceled || !filePath) return { canceled: true };
    fs.writeFileSync(filePath, ics, "utf8");
    return { ok: true, path: filePath };
  } catch (err) {
    return { error: String(err?.message || err) };
  }
});

// ----- Salvar texto genérico (CSV da extração em lote, logs, etc.) -----------
ipcMain.handle("save-text", async (_e, { text, filename, filtros }) => {
  try {
    const { canceled, filePath } = await dialog.showSaveDialog(win, {
      title: "Salvar arquivo",
      defaultPath: filename || "saida.csv",
      filters: filtros || [{ name: "CSV", extensions: ["csv"] }, { name: "Todos", extensions: ["*"] }]
    });
    if (canceled || !filePath) return { canceled: true };
    fs.writeFileSync(filePath, text, "utf8");
    return { ok: true, path: filePath };
  } catch (err) {
    return { error: String(err?.message || err) };
  }
});

// ----- Abrir URL no navegador externo do sistema -----------------------------
ipcMain.handle("open-external", async (_e, url) => {
  try { if (/^https?:\/\//i.test(url)) await shell.openExternal(url); return { ok: true }; }
  catch (e) { return { error: String(e?.message || e) }; }
});

// ----- GOOGLE AGENDA (OAuth + Calendar API) ----------------------------------
const GOOGLE_SCOPE = "https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.readonly";

ipcMain.handle("google-conectar", async (_e, { clientId, clientSecret }) => {
  return await new Promise((resolve) => {
    let done = false;
    const finish = (v) => { if (!done) { done = true; resolve(v); } };
    const server = http.createServer(async (req, res) => {
      try {
        const u = new URL(req.url, "http://127.0.0.1");
        const code = u.searchParams.get("code");
        res.end("<html><body style='font-family:sans-serif;background:#0F1115;color:#F5F2EA;padding:40px'><h2 style='color:#C9A227'>Conectado!</h2><p>Pode fechar esta janela e voltar ao aplicativo.</p></body></html>");
        const port = server.address().port;
        try { server.close(); } catch (e) {}
        if (authWin && !authWin.isDestroyed()) authWin.close();
        if (!code) return finish({ error: "Login cancelado." });
        const body = new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: `http://127.0.0.1:${port}`, grant_type: "authorization_code" });
        const tr = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
        const tok = await tr.json();
        if (!tok.access_token) return finish({ error: JSON.stringify(tok) });
        salvarTokens({ clientId, clientSecret, refresh_token: tok.refresh_token, access_token: tok.access_token, expiry: Date.now() + (tok.expires_in || 3500) * 1000 });
        finish({ ok: true });
      } catch (err) { finish({ error: String(err?.message || err) }); }
    });
    server.listen(0, "127.0.0.1", () => {
      const port = server.address().port;
      const params = new URLSearchParams({ client_id: clientId, redirect_uri: `http://127.0.0.1:${port}`, response_type: "code", access_type: "offline", prompt: "consent", scope: GOOGLE_SCOPE });
      authWin = new BrowserWindow({ width: 520, height: 700, title: "Conectar Google" });
      authWin.loadURL("https://accounts.google.com/o/oauth2/v2/auth?" + params.toString());
      authWin.on("closed", () => { try { server.close(); } catch (e) {} finish({ error: "Janela fechada antes de concluir." }); });
    });
  });
});

async function googleAccessToken() {
  const t = lerTokens();
  if (!t || !t.refresh_token) throw new Error("Google não conectado.");
  if (t.access_token && t.expiry && Date.now() < t.expiry - 60000) return t.access_token;
  const body = new URLSearchParams({ client_id: t.clientId, client_secret: t.clientSecret, refresh_token: t.refresh_token, grant_type: "refresh_token" });
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
  const j = await r.json();
  if (!j.access_token) throw new Error("Falha ao renovar token: " + JSON.stringify(j));
  t.access_token = j.access_token; t.expiry = Date.now() + (j.expires_in || 3500) * 1000; salvarTokens(t);
  return t.access_token;
}

ipcMain.handle("google-listar-agendas", async () => {
  try {
    const at = await googleAccessToken();
    const r = await fetch("https://www.googleapis.com/calendar/v3/users/me/calendarList", { headers: { Authorization: "Bearer " + at } });
    const j = await r.json();
    return { agendas: (j.items || []).map((c) => ({ id: c.id, nome: c.summary })) };
  } catch (e) { return { error: String(e?.message || e) }; }
});

function proximoDiaISO(d) { const dt = new Date(d + "T00:00:00"); dt.setDate(dt.getDate() + 1); return dt.toISOString().slice(0, 10); }

ipcMain.handle("google-criar-evento", async (_e, ev) => {
  try {
    const at = await googleAccessToken();
    const cal = ev.calendarId || "primary";
    const corpo = {
      summary: ev.titulo, description: ev.descricao || "",
      start: { date: ev.data }, end: { date: proximoDiaISO(ev.data) },
      reminders: { useDefault: false, overrides: [{ method: "popup", minutes: ev.lembrete != null ? ev.lembrete : 1440 }] }
    };
    if (ev.email) corpo.attendees = [{ email: ev.email }];
    const r = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(cal)}/events?sendUpdates=all`, {
      method: "POST", headers: { Authorization: "Bearer " + at, "Content-Type": "application/json" }, body: JSON.stringify(corpo)
    });
    const j = await r.json();
    return j.id ? { ok: true, link: j.htmlLink } : { error: JSON.stringify(j) };
  } catch (e) { return { error: String(e?.message || e) }; }
});

// ----- PJeOffice em localhost (certificado self-signed) ----------------------
// O PJeOffice assina/responde por https://localhost com cert próprio. Confiamos
// SOMENTE em localhost/127.0.0.1 — nunca em domínios externos.
app.on("certificate-error", (event, _wc, url, _error, _cert, callback) => {
  if (/^https?:\/\/(localhost|127\.0\.0\.1)([:/]|$)/i.test(url)) {
    event.preventDefault();
    callback(true);   // confia no localhost (PJeOffice)
  } else {
    callback(false);  // qualquer outro: comportamento padrão (não confia)
  }
});

// ----- GOV.BR e popups -------------------------------------------------------
// O evento new-window da <webview> foi descontinuado; tratamos a abertura de
// janelas pelo webContents do convidado (guest), mantendo o fluxo na mesma view.
app.on("web-contents-created", (_e, contents) => {
  if (contents.getType() === "webview") {
    contents.setWindowOpenHandler(({ url }) => {
      if (url && url !== "about:blank") contents.loadURL(url);
      return { action: "deny" };
    });
  }
});

app.whenReady().then(createWindow);

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

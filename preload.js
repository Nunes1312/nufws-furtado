// Ponte segura entre o main (Node) e o renderer (página). contextIsolation ON.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("appAPI", {
  // --- Login por certificado ---
  onCertRequest: (cb) => ipcRenderer.on("cert-request", (_e, data) => cb(data)),
  chooseCert: (index) => ipcRenderer.send("cert-choice", index),
  onCertChosen: (cb) => ipcRenderer.on("cert-chosen", (_e, data) => cb(data)),

  // --- IA (chamada feita no main, sem CORS) ---
  aiCall: (payload) => ipcRenderer.invoke("ai-call", payload),
  aiVision: (payload) => ipcRenderer.invoke("ai-vision", payload),

  // --- Agenda na nuvem ---
  agendaSend: (payload) => ipcRenderer.invoke("agenda-send", payload),
  saveICS: (payload) => ipcRenderer.invoke("save-ics", payload),

  // --- Salvar arquivo genérico (CSV do lote etc.) ---
  saveText: (payload) => ipcRenderer.invoke("save-text", payload),
  openExternal: (url) => ipcRenderer.invoke("open-external", url),

  // --- Google Agenda (OAuth) ---
  googleConectar: (payload) => ipcRenderer.invoke("google-conectar", payload),
  googleListarAgendas: () => ipcRenderer.invoke("google-listar-agendas"),
  googleCriarEvento: (payload) => ipcRenderer.invoke("google-criar-evento", payload)
});

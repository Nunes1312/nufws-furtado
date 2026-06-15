// Gera assets/icon.png (512x512) a partir da logo NuFws, usando o Electron
// para rasterizar o SVG/HTML. Rodar: npx electron gen-icon.js
const { app, BrowserWindow } = require("electron");
const fs = require("fs");
const path = require("path");
app.disableHardwareAcceleration();

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
  html,body{margin:0;width:512px;height:512px;background:#0a0a0a;display:flex;align-items:center;justify-content:center;border-radius:0}
  svg{width:380px;height:300px}
</style></head><body>
  <svg viewBox="0 0 84 64" xmlns="http://www.w3.org/2000/svg">
    <defs><linearGradient id="nf" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#FF8A00"/><stop offset="1" stop-color="#FFC234"/></linearGradient></defs>
    <text x="2" y="50" font-family="Arial, sans-serif" font-size="50" font-weight="800" letter-spacing="-2" fill="url(#nf)">NF</text>
    <path d="M70 24 a18 18 0 0 1 0 24" fill="none" stroke="url(#nf)" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M64 30 a11 11 0 0 1 0 12" fill="none" stroke="url(#nf)" stroke-width="4.5" stroke-linecap="round" opacity=".7"/>
  </svg>
</body></html>`;

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 512, height: 512, show: false, frame: false, backgroundColor: "#0a0a0a" });
  await win.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(html));
  await new Promise((r) => setTimeout(r, 700));
  const img = await win.webContents.capturePage();
  const out = path.join(__dirname, "assets", "icon.png");
  fs.writeFileSync(out, img.toPNG());
  console.log("icon.png gerado:", out, fs.statSync(out).size, "bytes");
  app.quit();
});

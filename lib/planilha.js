// ============================================================================
// PLANILHA — gera CSV (abre direto no Excel) a partir de linhas/colunas.
// Usa BOM UTF-8 para o Excel respeitar acentos.
// ============================================================================

window.Planilha = (function () {
  function escapar(v) {
    const s = v == null ? "" : String(v);
    return /[",;\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  // headers: [{chave, rotulo}] ou [string]; rows: [{chave: valor}]
  function toCSV(headers, rows, sep = ";") {
    const cols = headers.map((h) => (typeof h === "string" ? { chave: h, rotulo: h } : h));
    const linhaCab = cols.map((c) => escapar(c.rotulo)).join(sep);
    const linhas = rows.map((r) => cols.map((c) => escapar(r[c.chave])).join(sep));
    return "﻿" + [linhaCab, ...linhas].join("\r\n"); // BOM + CRLF
  }

  async function baixar(headers, rows, filename) {
    const csv = toCSV(headers, rows);
    return await window.appAPI.saveText({ text: csv, filename: filename || "extracao.csv" });
  }

  return { toCSV, baixar };
})();

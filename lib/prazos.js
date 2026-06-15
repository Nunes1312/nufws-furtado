// Prazos em DIAS ÚTEIS (Justiça do Trabalho, CLT art. 775). Portado da extensão.
// Edite FERIADOS_MOVEIS a cada ano e inclua feriados locais do seu TRT.
window.Prazos = (function () {
  const FERIADOS_FIXOS = ["01-01","04-21","05-01","09-07","10-12","11-02","11-15","11-20","12-25"];
  const FERIADOS_MOVEIS = [
    "2025-03-03","2025-03-04","2025-04-18","2025-06-19",
    "2026-02-16","2026-02-17","2026-04-03","2026-06-04"
  ];
  const pad = (n) => String(n).padStart(2, "0");
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const mmdd = (d) => `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const emRecesso = (d) => { const m = d.getMonth() + 1, dia = d.getDate(); return (m === 12 && dia >= 20) || (m === 1 && dia <= 20); };

  function ehDiaUtil(d) {
    const dow = d.getDay();
    if (dow === 0 || dow === 6) return false;
    if (FERIADOS_FIXOS.includes(mmdd(d))) return false;
    if (FERIADOS_MOVEIS.includes(iso(d))) return false;
    if (emRecesso(d)) return false;
    return true;
  }
  function somarDiasUteis(inicio, n) {
    const d = new Date(inicio); let c = 0;
    while (c < n) { d.setDate(d.getDate() + 1); if (ehDiaUtil(d)) c++; }
    return d;
  }
  function diasUteisAte(alvo, base = new Date()) {
    const a = new Date(alvo); a.setHours(0,0,0,0);
    const b = new Date(base); b.setHours(0,0,0,0);
    if (a.getTime() === b.getTime()) return 0;
    const s = a > b ? 1 : -1; let c = 0; const d = new Date(b);
    while (d.getTime() !== a.getTime()) { d.setDate(d.getDate() + s); if (ehDiaUtil(d)) c += s; }
    return c;
  }
  function classificarUrgencia(dias) {
    if (dias < 0) return { nivel: "vencido", rotulo: "VENCIDO" };
    if (dias === 0) return { nivel: "hoje", rotulo: "VENCE HOJE" };
    if (dias <= 2) return { nivel: "fatal", rotulo: "FATAL" };
    if (dias <= 5) return { nivel: "atencao", rotulo: "ATENÇÃO" };
    return { nivel: "tranquilo", rotulo: "NO PRAZO" };
  }
  return { ehDiaUtil, somarDiasUteis, diasUteisAte, classificarUrgencia, iso };
})();

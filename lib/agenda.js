// ============================================================================
// AGENDA — gera evento .ics (importável em qualquer agenda) e/ou envia para um
// webhook configurável (você liga sua agenda da nuvem depois, nas Configurações).
// ============================================================================

window.Agenda = (function () {
  const pad = (n) => String(n).padStart(2, "0");
  const dateOnly = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  const stamp = (d) => `${dateOnly(d)}T${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}Z`;
  const esc = (s) => String(s || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");

  // ev: { titulo, descricao, data:Date, advogado, processo }
  function gerarICS(ev) {
    const d = ev.data instanceof Date ? ev.data : new Date(ev.data);
    const ini = dateOnly(d);
    const fimDate = new Date(d); fimDate.setDate(fimDate.getDate() + 1);
    const fim = dateOnly(fimDate);
    const uid = `${(ev.processo || "proc").replace(/[^\d]/g, "")}-${ini}@pjecopiloto`;
    return [
      "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//PJe Copiloto Trabalhista//PT-BR//", "CALSCALE:GREGORIAN",
      "BEGIN:VEVENT",
      `UID:${uid}`,
      `DTSTAMP:${stamp(new Date())}`,
      `DTSTART;VALUE=DATE:${ini}`,
      `DTEND;VALUE=DATE:${fim}`,
      `SUMMARY:${esc(ev.titulo)}`,
      `DESCRIPTION:${esc((ev.advogado ? "Advogado(a): " + ev.advogado + "\n" : "") + (ev.descricao || ""))}`,
      "BEGIN:VALARM", "TRIGGER:-P2D", "ACTION:DISPLAY", "DESCRIPTION:Prazo se aproximando", "END:VALARM",
      "END:VEVENT", "END:VCALENDAR"
    ].join("\r\n");
  }

  // Monta o objeto de evento que vai pro webhook (formato genérico e neutro).
  function montarEvento(ev) {
    const d = ev.data instanceof Date ? ev.data : new Date(ev.data);
    return {
      titulo: ev.titulo,
      descricao: ev.descricao || "",
      advogado: ev.advogado || "",
      processo: ev.processo || "",
      data: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
      diaInteiro: true,
      origem: "PJe Copiloto Trabalhista"
    };
  }

  async function salvarICS(ev) {
    const ics = gerarICS(ev);
    const nome = `prazo-${(ev.processo || "processo").replace(/[^\d]/g, "")}.ics`;
    return await window.appAPI.saveICS({ ics, filename: nome });
  }

  async function enviarWebhook(webhookUrl, ev) {
    return await window.appAPI.agendaSend({ webhookUrl, event: montarEvento(ev) });
  }

  function toISODate(d) {
    const dt = d instanceof Date ? d : new Date(d);
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
  }

  // Lança o evento no melhor canal disponível: Google (OAuth) → webhook → .ics.
  async function lancar(cfg, ev) {
    if (cfg && cfg.googleConectado && cfg.googleAgenda) {
      const r = await window.appAPI.googleCriarEvento({
        calendarId: cfg.googleAgenda, titulo: ev.titulo, descricao: ev.descricao,
        data: toISODate(ev.data), lembrete: cfg.googleLembrete
      });
      return { msg: r.ok ? "Evento criado na Google Agenda." : "Erro no Google: " + (r.error || ""), ...r };
    }
    if (cfg && cfg.agendaWebhook) {
      const r = await enviarWebhook(cfg.agendaWebhook, ev);
      return { msg: r.error ? "Erro no webhook: " + r.error : (r.ok ? "Enviado à agenda (webhook)." : "Webhook respondeu " + r.status) };
    }
    const r = await salvarICS(ev);
    return { msg: r.ok ? "sem agenda conectada — salvei um .ics em " + r.path : (r.canceled ? "cancelado" : "erro ao salvar .ics") };
  }

  return { gerarICS, montarEvento, salvarICS, enviarWebhook, lancar, toISODate };
})();

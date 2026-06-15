/**
 * NuFws Furtado — ponte para a Agenda do Google.
 * Recebe o evento enviado pelo app e cria na agenda compartilhada.
 *
 * COMO USAR (uma vez):
 * 1. Acesse https://script.google.com  → Novo projeto.
 * 2. Cole este código.
 * 3. (Opcional) troque getDefaultCalendar() por getCalendarById('SEU_ID@group.calendar.google.com')
 *    para usar a agenda compartilhada do escritório (o ID fica em Configurações da agenda no Google).
 * 4. Implantar → Nova implantação → tipo "App da Web":
 *      - Executar como: Eu
 *      - Quem pode acessar: Qualquer pessoa
 * 5. Copie a URL gerada (termina em /exec) e cole em ⚙️ → "Webhook da agenda" no app.
 */
function doPost(e) {
  try {
    var ev = JSON.parse(e.postData.contents);
    var cal = CalendarApp.getDefaultCalendar(); // ou: CalendarApp.getCalendarById('ID@group.calendar.google.com')

    var data = new Date(ev.data + "T00:00:00");
    var titulo = ev.titulo || "Prazo";
    var desc =
      (ev.descricao || "") +
      "\n\nAdvogado(a): " + (ev.advogado || "") +
      "\nProcesso: " + (ev.processo || "") +
      "\nOrigem: " + (ev.origem || "NuFws Furtado");

    cal.createAllDayEvent(titulo, data, { description: desc });

    return ContentService
      .createTextOutput(JSON.stringify({ ok: true }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, erro: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

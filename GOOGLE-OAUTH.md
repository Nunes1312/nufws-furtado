# Conectar a Google Agenda (OAuth) — uma vez

Para o app criar eventos direto na sua Google Agenda (escolhendo qual agenda, lembrete e convidando o advogado), faça este setup **uma vez**.

## 1. Criar credenciais no Google Cloud
1. Acesse https://console.cloud.google.com → crie um projeto (ex.: "NuFws Furtado").
2. **APIs e serviços → Biblioteca** → procure **Google Calendar API** → **Ativar**.
3. **APIs e serviços → Tela de consentimento OAuth** → tipo **Externo** → preencha o básico → adicione seu e-mail em **usuários de teste**.
4. **APIs e serviços → Credenciais → Criar credenciais → ID do cliente OAuth** → tipo **App para computador (Desktop)**.
5. Copie o **Client ID** e o **Client Secret**.

## 2. Conectar no app
1. Abra o app → **⚙️ Configurações** → seção **📅 Google Agenda**.
2. Cole **Client ID** e **Client Secret** → clique **Conectar Google**.
3. Faça login na janela do Google e autorize. Volta como **"conectado ✓"**.
4. Escolha a **Agenda** (lista carrega sozinha), o **lembrete** (ex.: 1440 min = 1 dia antes) → **Salvar**.

## 3. Usar
- No **Copiloto**: *"defina na agenda para o Dr. Fulano dia 25/06"* → cria o evento.
- Na aba **Prazo & Agenda**: calcule o vencimento → **Lançar prazo na agenda**.

## Notas honestas
- Enquanto a Tela de Consentimento estiver em "teste", só os e-mails cadastrados como **usuários de teste** conseguem conectar (suficiente para o escritório). Para uso amplo, publique a tela.
- Sem OAuth, o app ainda funciona via **Webhook** (Apps Script — ver `GOOGLE-AGENDA.gs`) ou gerando um **`.ics`**.
- As credenciais ficam só na sua máquina; o token de acesso é guardado em `google-tokens.json` na pasta de dados do app.

# Roteiro de teste — PJe Copiloto (TRT4)

Siga na ordem. Em cada passo há **✅ sucesso** e **⚠️ se falhar** (o que anotar). No fim tem uma **ficha de retorno** — me mande ela preenchida que eu calibro o que precisar.

> É esperado que **os seletores precisem de ajuste** no primeiro contato com o TRT4 real. Não é erro seu — é justamente o que este teste serve para descobrir. Por isso peço os trechos de texto/prints.

---

## 0. Pré-requisitos
- [ ] Token A3 conectado **ou** certificado A1 instalado.
- [ ] **PJeOffice rodando** (como você já usa no Chrome).
- [ ] Electron já instalado (o `dist` + `path.txt` que você colocou na mão).

## 1. Abrir o app
```
cd "C:\Users\Computador08\Desktop\Extensao inaceta\PJeCopiloto-App"
npm start
```
- ✅ Abre a janela com a barra no topo, a página do TRT4 à esquerda e o painel "⚖️ Copiloto" à direita.
- ⚠️ Se nem abrir: me mande o erro do terminal.

## 2. Configurar a IA (⚙️)
- [ ] Clique em **⚙️** → escolha **API** → cole sua chave (Anthropic/Claude ou OpenAI) → em Advogados, escreva 1 ou 2 nomes → **Salvar**.
- ✅ Fechou o modal sem erro.

## 3. Login no PJe (o teste mais importante)
**3a. Certificado:** no seletor do topo escolha **"TRT4 — 1º grau (certificado)"**.
- ✅ Aparece o **modal "Selecione o certificado"** com o seu certificado listado → escolhe → digita o PIN → entra no painel.
- ⚠️ Anote: o modal apareceu? O certificado estava na lista (ou veio vazio)? Entrou no painel?

**3b. Gov.br:** abra a tela de login do PJe e clique em **"Entrar com gov.br"**.
- ✅ O fluxo gov.br acontece dentro do app e volta logado.
- ⚠️ Anote onde travou, se travar.

## 4. Caso único — Analisar
- [ ] Abra **um processo seu** no painel do PJe (a tela dos autos/linha do tempo).
- [ ] No painel, deixe **Leitura profunda** marcada e clique **🔎 Analisar processo aberto**.
- Acompanhe o **Log** (ele mostra "Lendo capa", "Abrindo e lendo: ...", etc.).
- ✅ Sai um resumo estruturado e limpo no campo Resultado.
- ⚠️ **Importante p/ calibrar:** copie o que apareceu no **Log** e o **Resultado** (mesmo que ruim). Se o resumo disser muito "não consta", provavelmente os seletores não acharam os documentos — é o que vou ajustar.

**4b. OCR:** marque **"OCR em PDF escaneado"** e analise de novo um processo cujos documentos sejam PDFs digitalizados.
- ✅ O log mostra "tentando OCR por imagem…" e o resumo melhora.

**4c. Agêntico:** no campo de intenção digite `entre na contestação` (ou outro documento que exista na linha do tempo) → **▶ Executar**.
- ✅ Ele navega até o documento e responde sobre ele.
- ⚠️ Se disser "não encontrei na linha do tempo", me diga **como o item aparece escrito** na tela.

**4d. Prazo + agenda:** preencha uma data de intimação + dias úteis → **Calcular vencimento** → escolha o advogado → **📅 Lançar prazo na agenda** (sem webhook ele salva um `.ics`).
- ✅ Mostra o vencimento e salva/lança.

## 5. Lote (automação)
Clique **🗂️ Lote**. Para cada fluxo, cole **2-3 processos** (de preferência **URLs** copiadas da barra ao abrir cada processo):

- [ ] **📊 Extração para planilha** → **Rodar lote** → veja a tabela → **⬇️ Baixar CSV**.
- [ ] **⏰ Monitor de prazos** → Rodar → veja se ordena por urgência.
- [ ] **📝 Triagem / resumo em massa** → Rodar → veja os resumos.
- ✅ A tabela aparece e o CSV abre no Excel.
- ⚠️ Se os processos **não abrirem** ao colar **número** (em vez de URL), é porque falta o **Template de busca** (⚙️) — me diga e eu monto o do TRT4.

---

## 📋 Ficha de retorno (me mande preenchida)
1. **Login certificado:** ( ) ok ( ) modal vazio ( ) erro: __________
2. **Login Gov.br:** ( ) ok ( ) travou em: __________
3. **Analisar (caso único):** cole aqui o **Log** e o **Resultado**: __________
4. **OCR:** ( ) melhorou ( ) erro: __________
5. **Agêntico ("entre na…"):** ( ) achou ( ) não achou — como o item aparece escrito: __________
6. **Lote por URL:** ( ) abriu os processos ( ) erro: __________
7. **Lote por número:** ( ) abriu ( ) não (precisa do template) 
8. **Qualquer print** das telas que deram errado ajuda muito.

Com isso eu ajusto `lib/pje-read.js` (leitura), o template de busca e os prompts pro TRT4.

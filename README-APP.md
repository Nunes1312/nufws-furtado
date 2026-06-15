# NuFws Furtado — App (Electron)

App desktop do escritório **Furtado Advocacia** (trabalhista, PJe TRT4). Embute o PJe e coloca um **copiloto de IA (chat orquestrador)** ao lado, com **automação em lote** (RPA + IA). Tudo em **modo leitura**: o app lê, navega e analisa — **nunca protocola, assina ou escreve** sozinho.

Interface profissional: **rail de ícones** (Copiloto · Análise · Prazo & Agenda · Lote · ⚙️), **navegador jurídico com abas + favoritos** (PJe, TST, TRT4, Jusbrasil, Escavador, DJEN…) e **painel redimensionável** (arraste a divisória). Paleta preto + dourado contido + laranja só em alertas.

> 🦁 Logo do leão em `assets/logoleao.png`. Instalador `.exe`: **INSTALADOR.md**. Google Agenda OAuth: **GOOGLE-OAUTH.md** (ou webhook via **GOOGLE-AGENDA.gs**).

## Instalar e abrir
```
npm install
npm start
```
> Se o `npm install` não baixar o motor do Electron (firewall/antivírus), use o método manual de download do binário (zip do Electron → `node_modules\electron\dist` + `path.txt`).

## Configurar (⚙️, primeira vez)
- **Motor de IA:** API (cole a chave Anthropic/Claude ou OpenAI) **ou** "Sem API" (usa uma aba interna do Claude/ChatGPT/Gemini — faça login nela).
- **Prompt do resumo:** editável (vazio = padrão limpo).
- **Advogados:** um por linha (aparecem no seletor de agenda).
- **Webhook da agenda:** opcional; ligue sua agenda na nuvem depois. Sem ele, o app gera um arquivo `.ics`.
- **Template de busca por número:** para o lote aceitar números (use `{numero}`).

## O que o app faz

### 0. Copiloto (chat orquestrador, topo do painel)
Chat que **executa funções e orienta** o operador (não altera o app). Ex.: *"analise o processo 0020133-…"* → resume; *"defina na agenda para o Dr. X"* → pergunta o dia e cria o evento. Funções: analisar processo, ler documento, calcular prazo, definir na agenda. Em ⚙️ você cadastra **Regras de atribuição** (advogado/prazo) para o copiloto sugerir a agenda. Funciona no **modo API** (Claude/OpenAI ou IA local compatível).

### 1. Caso único (painel à direita)
- **🔎 Analisar processo aberto:** com **leitura profunda** ligada, abre os documentos-chave (inicial, contestação, sentença/ata, laudo…), lê cada um e gera um **resumo limpo** com identificação, objeto, andamento, prazos e pontos de atenção.
- **OCR em PDF escaneado** (caixa de seleção, modo API): se um documento vier como imagem/PDF sem texto, o app tira um print e a **IA multimodal transcreve** — sem instalar nada.
- **Intenção livre / agêntico:** digite o que quer — ex.: *"entre na contestação"* (ele navega e lê aquele documento), *"gere uma réplica"*, *"monte a linha do tempo"*.
- **Prazo + agenda:** calcula vencimento em **dias úteis** (CLT art. 775, com feriados e recesso), escolhe o advogado e **lança na agenda** (webhook) ou salva **.ics**.

### 2. Automação em lote (🗂️ Lote) — RPA + IA
Cole **uma URL ou número por linha**; o bot processa **em sequência** (respeita o servidor do tribunal), com **retry**, **parar** e **auditoria** no log. Três fluxos (escolha no seletor):
- **📊 Extração para planilha:** a IA extrai os **campos** que você definir → **tabela + CSV** (Excel).
- **⏰ Monitor de prazos da carteira:** a IA identifica a intimação e o tipo de ato; o app calcula o **vencimento em dias úteis** e a **urgência**, ordenando os mais críticos no topo. ⚠️ Os prazos são **estimativas para triagem** — confirme cada um no PJe.
- **📝 Triagem / resumo em massa:** para cada processo, um **resumo curto** (objeto, fase, risco/prazo) → tabela + CSV. Ideal para carteira nova / due diligence.

## Arquitetura (camada de orquestração)
| Arquivo | Papel |
|---|---|
| `main.js` | Janela, login (certificado/Gov.br), localhost (PJeOffice), IPC: IA, agenda, salvar CSV/.ics |
| `preload.js` | Ponte segura main↔tela |
| `index.html` / `styles.css` / `renderer.js` | UI e orquestração da tela |
| `lib/pje-read.js` | **Ações de leitura** sobre a webview (abrir/ler/navegar) — *as "activities" do RPA* |
| `lib/agent.js` | Agente de caso único + leitura profunda + skills |
| `lib/workflows.js` | **Receitas** de processo (1ª: extração → planilha) |
| `lib/orquestrador.js` | **Motor de lote**: fila sequencial, retry, parar, progresso, auditoria |
| `lib/planilha.js` | Gera CSV (Excel) |
| `lib/ai-external.js` | Modo "sem API" (dirige aba interna de IA) |
| `lib/agenda.js` | Evento .ics + webhook |
| `lib/prazos.js` | Dias úteis da JT (testado: `../PJe Copiloto Trabalhista/test/prazos.test.js`) |

## Limites honestos (estado atual)
- **Sequencial, não paralelo:** o lote roda um processo por vez (uma webview). Paralelismo (várias webviews) é evolução — e mexe com limites do tribunal.
- **Seletores/navegação são frágeis:** quando o PJe muda, ajuste `lib/pje-read.js` (leitura) e o **template de busca** (lote por número). Há rede de segurança (texto da tela).
- **OCR por visão:** funciona só no **modo API** (a aba externa não recebe imagem) e consome tokens (manda a imagem ao modelo). Captura a página visível + alguns scrolls; PDFs muito longos podem precisar de mais páginas.
- **Monitor de prazos:** o prazo em dias é **estimado pela IA** conforme o ato — é triagem, não cálculo oficial. Sempre confirme no PJe.
- **Modo leitura:** não há nenhuma ação que escreva no PJe. Protocolo/assinatura permanece manual, por segurança e por respeito aos termos dos tribunais.
- **Não testado no Chrome/Electron real ainda** — sintaxe validada (`node --check` em todos os arquivos). O teste de verdade é abrir e usar.

## Próximos passos
1. Paralelismo controlado + painel de ROI (horas economizadas, taxa de erro).
2. Auto-cura de seletores via IA (quando o PJe muda, a IA relocaliza o elemento).
3. OCR multipágina mais robusto para PDFs longos.
4. Geração de minutas em série (workflow de lote para peças repetitivas).

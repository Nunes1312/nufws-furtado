# Gerar o instalador (.exe) — NuFws Furtado v1.0

O app já está pronto para uso. Para empacotar num **instalador profissional** (atalho na área de trabalho + menu Iniciar, nome **sem versão**), siga abaixo.

> Faça numa máquina com **internet boa** — o `electron-builder` baixa componentes (~100 MB) na 1ª vez.

## Passos
Na pasta `PJeCopiloto-App`, no PowerShell:
```
npm install
npm run dist
```

## Resultado
Na subpasta **`dist/`** sai:
```
NuFws Furtado Setup.exe        ← sem número de versão no nome
```
É esse o arquivo que você instala/distribui. Ao rodar, o instalador:
- mostra o nome **NuFws Furtado** (sem versão),
- deixa escolher a pasta,
- cria atalho na **área de trabalho** e no **menu Iniciar**,
- abre o app ao terminar.

## Ícone do leão
- A **janela** e a **tela de abertura (splash)** já usam o leão (`assets/logoleao.png`).
- O **.exe e o instalador** usam `assets/logoleao.png` como ícone. ⚠️ Se o `npm run dist` reclamar do tamanho, é porque o ícone precisa ser **≥ 256×256**: redimensione o `logoleao.png` (ou exporte um `.ico` 256 e troque `"icon": "assets/logoleao.png"` por `"assets/icon.ico"` em `package.json` → `win`).

## Imagem no instalador (lateral elegante) — opcional
Preparei a arte em `assets/installer-sidebar.svg` (tema do app: preto + dourado + leão).
1. Abra o SVG e **substitua o "NF" pelo leão real** se quiser (ou deixe como está).
2. Exporte para **BMP 164×314** salvando como `assets/installer-sidebar.bmp`.
3. No `package.json`, dentro de `"nsis"`, adicione a linha:
   ```
   "installerSidebar": "assets/installer-sidebar.bmp",
   ```
4. Rode `npm run dist` de novo.
> Não dá para gerar o `.bmp` automaticamente aqui (é binário). Por isso deixei o SVG pronto + a linha exata para colar.

## Checklist final
- [ ] `npm start` abre o app com a **splash** e funciona.
- [ ] Logo do leão em `assets/logoleao.png` (≥256×256 para o ícone do instalador).
- [ ] `npm run dist` gera `dist/NuFws Furtado Setup.exe`.
- [ ] (Opcional) `installer-sidebar.bmp` para a imagem lateral.

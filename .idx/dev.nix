# Ambiente do Firebase Studio (IDX). Resolve o aviso "dev.nix not found".
# Observação honesta: este app é Electron (desktop). O Firebase Studio NÃO roda
# a janela do Electron — o preview abaixo serve os ARQUIVOS ESTÁTICOS, útil para
# pré-visualizar o "NuFws-Esqueleto-Editavel.html" e editar o código com o Gemini.
{ pkgs, ... }: {
  channel = "stable-24.05";
  packages = [ pkgs.nodejs_20 ];
  idx = {
    extensions = [ ];
    previews = {
      enable = true;
      previews = {
        web = {
          command = [ "npx" "-y" "http-server" "-a" "0.0.0.0" "-p" "$PORT" "-c-1" "." ];
          manager = "web";
        };
      };
    };
  };
}

# Agente de vagas

1. O agente lê arquivos PDF com texto e DOCX em `%USERPROFILE%\Desktop\curriculo` e na pasta `Curriculos` do projeto.
2. **Atalho rápido com sua lista importada (`vagas-importadas.txt`):** abra `Iniciar-Lista.cmd` (ou execute `node agente.mjs --somente-lista`). O painel `Vagas.html` será gerado apenas com as vagas de `vagas-importadas.txt` filtradas para **IA / Python / Dados** e ordenadas por similaridade com seu currículo.
   - Para incluir também as listagens públicas das APIs (Remotive, Remote OK e Himalayas), abra `Iniciar.cmd`.
   - Flags disponíveis:
     - `--somente-lista`: usa apenas a lista importada (mais rápido, sem consultar APIs).
     - `--lista <arquivo>`: informa outro arquivo `.txt` de vagas (padrão: `vagas-importadas.txt`, se existir).
     - `--todas`: desativa o filtro automático de IA/Python/Dados na lista importada.
     - `--buscar`: apenas gera/atualiza `Vagas.html` sem abrir o Chrome.
     - `--teste`: executa testes locais com dados fictícios.
3. No primeiro uso, confira os dados de contato exibidos no terminal. Eles são salvos em `perfil.json` (ignorado pelo Git) e reutilizados automaticamente — pressione **Enter** para manter um valor ou digite `-` para limpar.
4. O painel `Vagas.html` traz filtros interativos por **Origem** (`Lista` / `APIs`), **Nível** (`Pleno / Jr / Aberto` / `Sênior / Lead`), **Moeda** (`USD` / `BRL`), **Portal** (`Form direto` / `Com login`), busca por texto e opção **Ocultar já enviadas** (com base em `historico.txt`). No fim da página há a tabela de buscas via Google nos 20 portais.
5. **Fluxo assistido no Chrome:**
   - O Chrome abre com sessão persistente em `.chrome-perfil/` (ignorado pelo Git), preservando logins entre execuções.
   - Abra a vaga desejada a partir do `Vagas.html` (e faça login no portal, se necessário). Se houver várias descrições na página, selecione o texto com o mouse. Volte ao terminal e pressione **Enter**.
   - Confirme com **Enter** para analisar ou `P` para pular. A IA local compara trechos dos primeiros 6.000 caracteres de cada currículo e da descrição. A pontuação não mede chance de contratação.
   - Escolha o número do currículo (Enter usa o #1 mais similar; `P` ou `0` pula).
   - Abra o formulário de candidatura no Chrome e volte ao terminal. Confira o endereço, arquivo e dados antes de digitar `SIM`. Isso autoriza o preenchimento automático (nome, e-mail, telefone, LinkedIn, GitHub/portfólio, cidade) e o upload do currículo.
   - Complete manualmente perguntas personalizadas, CAPTCHA/verificações e clique em Enviar pelo próprio site.
   - Digite `OK` para registrar o endereço sem parâmetros em `historico.txt`. Digite `S` no início da próxima análise para fechar a sessão.

Formulários incorporados de outros domínios e etapas adicionais podem exigir intervenção manual. Não digite senhas no terminal.

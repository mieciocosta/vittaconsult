# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.

# VittaConsult — o CRM de WhatsApp de Consultas e Terapias (Vittalis Saúde, São Luís-MA)

Dono/master: Dr. Miécio (fale em PT-BR com ele, com calor e sem jargão). Nasceu em 16/12/2026 com o pedido: "um CRM vinculado ao WhatsApp, dentro das políticas da Meta, onde os leads caem e as atendentes conversam igual ao WhatsApp: áudio, imagem, PDF, vídeo", com a tecnologia e o visual do **VittaGestão** (`mieciocosta/vittahome`) e as lições do **VittaHub** (o CRM de vacinas) e do **VittaMed** (consultas e terapias).

## Stack e deploy

- **Next.js 16 (App Router) + React 19 + TypeScript + Tailwind v4**, tudo em `src/`. Copiado do VittaGestão: `globals.css` (tokens claro/escuro, `cartao`, `campo`, `botao-primario`, `vidro`), `layout.tsx` (tema pelo cookie `vc_tema`, `AJUSTE_CELULAR`), `menu-lateral`, `ilha`, `tema-botao`, `icones`, `ui`.
- **Prisma 7 + PostgreSQL** com driver adapter; conexão no `prisma.config.ts`; cliente gerado em `src/generated/prisma` (fora do git, no `postinstall`). Modelos de `@/generated/prisma/models`, enums de `@/generated/prisma/enums`.
- **Migração própria no boot** (`src/instrumentation.ts` → `lib/migrar.ts`, só `IF NOT EXISTS`, nunca DROP). Mexeu no `schema.prisma`, acrescente o `ALTER` lá. Não existe passo manual de migrate.
- **Login próprio** (`jose` em cookie httpOnly `vittaconsult_sessao`, `bcryptjs`). Num banco NOVO nasce só a conta da direção (`lib/equipe.ts`), com a senha `VITTACONSULT_SENHA_INICIAL` (ou a histórica do projeto, com aviso no log); a troca é obrigatória no 1º acesso. O resto da equipe a direção cadastra em **Equipe**, cada pessoa com uma senha provisória que aparece UMA vez (nunca guardada, nunca no código).
- **O cadastro manda, não o token** (lição do VittaHub, 24/09): o cookie só tem o id; papel e setores são lidos do banco a cada pedido (`lib/auth.ts`). Conta desativada perde o acesso no próximo clique.
- **Deploy: Railway**, push na `main` → build + boot (~3 min). Sem staging. `railway.json` com healthcheck em `/login`. Variáveis: `DATABASE_URL`, `AUTH_SECRET`, `APP_URL`, `VITTACONSULT_SENHA_INICIAL`, `VITTACONSULT_DEMO`, `WHATSAPP_PROVIDER`, `META_ACCESS_TOKEN`, `META_PHONE_NUMBER_ID`, `META_WABA_ID`, `META_APP_SECRET`, `META_VERIFY_TOKEN`, `VITTAMED_API_URL`, `INTEGRACAO_TOKEN` (só os NOMES ficam aqui; valores só no Railway). **Construtor: Railpack** com `engines.node >=22.12 <23` (16/12: o 1º deploy caiu porque o Nixpacks instalou o Node 22.11 e o Prisma 7 exige 22.12+).
- Build local: `DATABASE_URL=postgresql://x:x@localhost:1/x AUTH_SECRET=x npm run build` (o Prisma exige a variável mesmo sem conectar). O `ffmpeg-static` está em `serverExternalPackages` e as chamadas levam `/*turbopackIgnore: true*/`.

## Regras que valem ouro

- **WhatsApp SÓ pela API oficial da Meta (Cloud API), um número só.** Nada de Z-API, Evolution ou bot. `lib/whatsapp.ts` é a única porta: sem `WHATSAPP_PROVIDER=meta` nada sai (desligamento de emergência). O webhook (`/api/webhook/whatsapp`) confere a assinatura `X-Hub-Signature-256` com o `META_APP_SECRET`, aceita só o `META_PHONE_NUMBER_ID` configurado, responde 200 na hora e processa depois; `smb_message_echoes` (coexistência com o app do celular) entra como mensagem da clínica ("Celular da clínica").
- **Nenhum robô fala com o cliente.** Toda mensagem sai porque alguém tocou em enviar. Respostas prontas (`/atalho`) só vão pra caixa de escrever. IA, se um dia entrar, só fala com a equipe.
- **Janela de 24h da Meta**: `conversas.ultimaDoClienteEm` é a única fonte. Fora dela, a tela trava a caixa e oferece só os **modelos aprovados** (`/api/modelos`, lidos da WABA). O servidor também recusa (`enviarMensagem`), pra tela velha em cache não mandar nada.
- **Erro da Meta vira português** (`traduzirErroMeta`), o balão mostra "❌ não enviado · motivo" e **🔁 Reenviar** manda a MESMA linha (não cria outra). Nova tentativa automática só em erro passageiro (a Meta respondeu erro = não duplica); timeout de rede não repete.
- **Áudio**: o navegador grava webm/mp4; `lib/audio.ts` (ffmpeg) converte pra nota de voz ogg/opus mono com o tratamento de voz do VittaHub (silêncio do começo, passa-alta, chiado, loudnorm); recusada pela Meta, sai como MP3 (plano B). Não converteu = o áudio NÃO sai. O que fica na conversa é o arquivo que o cliente recebeu. O áudio do cliente (ogg) toca no Safari pelo `?como=mp3` (`/api/midia/:id`, convertido uma vez e guardado como `midias.derivadaDe`).
- **Mídia (bytes) mora na tabela `midias` e NUNCA viaja na lista nem no tempo real** (lição do VittaHub, 23/11: US$ 162 de tráfego num mês). A tela busca por `/api/midia/:id` com cache privado de 1 dia. Coluna nova com arquivo entra nessa regra.
- **Tempo real por SSE** (`/api/eventos`, barramento em memória `lib/eventos.ts`, 1 instância no Railway). O `/api/eventos` repassa só o que a pessoa pode ver (mesma `podeVer`). Reserva: a lista se renova a cada 15 s só quando o SSE cai.
- **Quem vê o quê, UM lugar só** (`lib/permissoes.ts`, usada na lista, ao abrir, no SSE e em toda ação): MASTER e GESTAO veem tudo; **SUPERVISAO é do SETOR dela, não da clínica** (lição do VittaHub que custou 4 vazamentos): fila, a própria carteira e as conversas do setor; ATENDENTE vê a fila de leads (sem dona, últimos 7 dias) e a própria carteira. **Conversa com dona é só da dona**, da supervisora do setor e da gestão. Quem responde um lead sem dona assume (`assumirAoResponder`). Transferir leva um recado que vira nota interna (nunca vai ao cliente).
- **Setor da conversa = o que o cliente procura** (`setorPelaProcura`, regra fixa de palavras, sem IA); a escolha da equipe vence sempre (`setorManual`).
- **Privacidade**: telefone mascarado nas LISTAS pra quem não é gestão (`telefoneNaLista`), completo na conversa aberta; contato sem nome aparece como "Cliente VC-0001" (`nomeDeExibicao`, só na tela, nunca gravado). Opt-out ("parar", "sair", "não quero receber") marca o contato: modelo não sai mais.
- **Fuso de São Luís (UTC-3)**: `lib/datas.ts` (`hojeISO`, `hora`, `rotuloDia`). Nunca `toISOString()` pra "hoje".
- **Auditoria nunca trava a operação e nunca guarda dado sensível** (`lib/auditoria.ts`): ids, nomes de ação e contagens; nunca texto de mensagem, telefone, senha ou token.
- **Nada de segredo, CPF ou telefone de cliente em código, commit, log ou aqui.** Os clientes de exemplo do modo de teste usam números fictícios (5598900000001…) e sobrenome "Exemplo".

## 🧪 Modo de teste (pedido do dono, 16/12: "deixa uma parte pra teste, quero logar, conversar, mandar áudio, tudo mockado")

`VITTACONSULT_DEMO=true` + a API oficial NÃO configurada (`lib/demo.ts`): a base nasce com 5 clientes fictícios (um deles vindo de "anúncio"), a Meta é fingida (`simularEnvio`: entregue em 1,5 s, lida em 4 s, o cliente responde em ~6 s; áudio da equipe volta como áudio do cliente) e um lead novo chega a cada 4 min. A tela avisa "🧪 Modo de teste". Com a API configurada, o simulador NÃO manda mais nada (só a semente, se a base estiver vazia). Pra ligar de verdade: preencher as variáveis `META_*` e `WHATSAPP_PROVIDER=meta` no Railway (passo a passo na tela **WhatsApp**, só da direção).

## 🔗 Ponte com o VittaMed (16/12, etapa escolhida pelo dono: "Ponte com o VittaMed")

- **O VittaMed é a fonte** de paciente, agenda, sessões e planos; o VittaConsult **só lê** e nunca escreve lá. Evolução, diagnóstico, receita, CPF e dinheiro NÃO vêm pra cá. Nada é inventado: campo que o VittaMed não manda fica vazio.
- Lado do VittaMed: rotas `/api/integracao/{status,profissionais,pacientes,atendimentos,planos}` (PR `mieciocosta/vittamed#413`; contrato espelhado em `docs/integracao-vittamed.md`), autenticadas pelo header `x-integracao-token` = `INTEGRACAO_TOKEN` (16+ caracteres, o MESMO nos dois Railways; no VittaMed já serve o VittaHub e o VittaGestão).
- Lado daqui: `lib/vittamed.ts` (cliente; sem `VITTAMED_API_URL`/`INTEGRACAO_TOKEN` responde `configurado: false` dizendo o que falta, nunca em silêncio; só o SERVIDOR chama, o navegador nunca vê o token) e `lib/sincronizar.ts` (`sincronizarComVittamed`, uma por vez, idempotente por `externoId`: profissionais → pacientes paginados e incrementais (`?desde=` 2 dias antes da última rodada boa) → atendimentos −60/+60 dias → planos; resultado em `configuracoes.sincronizacao_vittamed`). Roda 30 s depois do boot e a cada 10 min (`instrumentation.ts`) e pelo botão **Sincronizar agora** (Server Action `actions/integracao.ts`, só direção).
- Tabelas locais `profissionais`, `pacientes` (`origem` VITTAMED | DEMO, pra varrer a demonstração sem levar paciente de verdade), `atendimentos`, `planos` (schema + `migrar.ts`). Paciente ↔ conversa casam pelos **8 últimos dígitos do telefone** (`familiaDoTelefone`); "atrasado"/"acabando"/idade são derivados na leitura, nunca gravados.
- Telas: faixa 🩺 no alto da conversa (`components/chat/faixa-familia.tsx`: paciente, idade, responsável, profissional, próximo atendimento, sessão X de T, faltas em 60 dias, "Ficha no VittaMed ↗"; vem em `familia` no `GET /api/conversas/:id`), **Pacientes** (`/painel/pacientes`, todo mundo; busca, filtros Atende hoje / Esta semana / Plano acabando / Com faltas / Sem conversa aqui, 💬 Abrir conversa; sem telefone na tela) e **Integração VittaMed** (`/painel/integracao`, só direção: ponte, última sincronização, contagens, botão, passo a passo; nunca mostra o token).
- 🧪 Modo de teste sem a ponte: `lib/demo-pacientes.ts` cria 3 pacientes/3 profissionais fictícios (`origem = DEMO`) ligados aos clientes de exemplo. Com a ponte configurada, a semente não roda.
- Testes: `testes/mock-vittamed.cjs` (VittaMed simulado, dados fictícios, com o bilhete da entrada logada) e `testes/ponte-ui.cjs` (rodada A = modo de teste, 41 checagens: ponte, cartão, potenciais, som; rodada B = ponte apontando pro mock, 17 checagens; cabeçalho diz como rodar).
- `lib/datas.ts` ganhou `rotuloData(dia)` pra DIA puro (`@db.Date`) olhando pra frente ("Amanhã", "quinta-feira") sem passar por `new Date(dia)`, que viraria o dia anterior em São Luís.

## 📅 Cartão oficial de agendamento (16/12, etapa escolhida pelo dono: "Cartão de agendamento")

- **Fonte ÚNICA: `lib/cartao.ts`** (módulo puro, sem banco: a tela monta a prévia e o servidor lê o mesmo). Mesmo formato ditado pelo dono no VittaHub: título por assunto (✅ Consulta / Sessão de terapia / Avaliação confirmada; 📌 pré-agendada com a frase que pede o sim; 🔔 Sua consulta é amanhã / é hoje), 📁 Cliente, 👶🏻/🧑🏻 Paciente (adulto = paciente igual ao cliente), 📅 Data com o dia da semana, 🕓 Horário, 💰 Investimento (só quando a atendente põe; Pix/débito = "à vista", crédito/boleto com parcelas), 👩‍⚕️ Profissional (Especialidade), 📍 Local, 📌 Serviço, 📝 Observação, o bloco do ENDEREÇO (só quando é na clínica; `ehNaClinica`), `FECHAMENTO` e `INSTAGRAM` **verbatim** (texto do dono é LEI). NUNCA montar cartão solto em outro lugar. `lerCartao` lê o cartão de volta (não mude os rótulos sem mexer lá); `mensagemEndereco()` nasce do mesmo bloco.
- Na conversa (`components/chat/folha-cartao.tsx`, botão **📅 Cartão de agendamento** na fileira acima da caixa, junto do **📍 Endereço**): a folha chega PREENCHIDA, nesta ordem: o próximo atendimento do VittaMed (paciente, data, hora, profissional, especialidade, serviço) → o último cartão que circulou na conversa → o paciente da família → só o nome do cliente e hoje. Tipo (confirmado/pré-agendado/é amanhã/é hoje), clínica ou residência, investimento com forma e parcelas, observação, prévia ao vivo e **✍️ Pôr na caixa de escrever**: NADA sai sozinho, a atendente toca em enviar. Não existe lembrete automático aqui (nenhum robô fala com cliente).
- O VittaMed continua sendo a agenda: o cartão enviado NÃO cria agendamento aqui (a mensagem só fica marcada em `dados.cartao` com data/hora/serviço, pra achar o último que circulou).
- Testes: `testes/cartao.mjs` (14, `node --experimental-strip-types testes/cartao.mjs`) e os passos do cartão dentro do `testes/ponte-ui.cjs` (rodada A).

## 🎯 Clientes em Potencial (16/12, etapa escolhida pelo dono)

- `lib/potenciais.ts` (`listarPotenciais`, REGRA FIXA, sem IA; mesma `whereVisivel` do chat): entra quem escreveu pra clínica e ainda não tem plano ativo no VittaMed (pelos 8 últimos dígitos do telefone; quem tem vira "✅ Já fecharam"), fora opt-out e quem a equipe tirou (`conversas.potencialFora`, PATCH `{acao:"potencial", fora}`; auditoria `tirou_potencial`/`voltou_potencial`). Sinais: 🆘 ninguém respondeu (nenhuma SAIDA que não seja nota), ⏳ esperando (cliente falou por último), 🧊 parou (clínica por último há 2 a 60 dias, sem atendimento marcado), 📅 agendado e 🩺 já fez consulta (atendimentos do VittaMed), 🔥/🌤️/❄️ pela última mensagem. Ordem: 🆘 primeiro, depois do mais novo ao mais antigo (pedido do dono no VittaHub). `pediu` = última mensagem de texto do cliente com números longos virando •••; nunca telefone.
- Tela `/painel/potenciais` (menu e cápsula do celular; `app/painel/potenciais/potenciais.tsx`): ladrilhos que filtram, busca, cartões com 👀 Abrir, **✍️ Abrir com a frase** (a frase de `lib/potenciais-frase.ts`, sem R$ e sem travessão, vai pro `sessionStorage vc_rascunho_<id>` e a conversa abre com ela na caixa: nada sai sozinho), 📋 copiar, 📥 Pôr na minha carteira (= assumir, só sem dona), 🚫 Não é potencial (com Desfazer) e a lista 🚫 Tirados. Relê a cada 2 min com a aba à vista. `GET /api/potenciais?tirados=1`.

## 🔐 Ficha no VittaMed já logada (16/12, pedido do dono: "quando eu clicar na ficha, ele já tem que logar automaticamente no VittaMed")

- É feito nos DOIS lados. VittaMed: `POST /api/integracao/acesso` (token da ponte; `{email, destino, origem}`) devolve a URL de entrada com um **bilhete** (JWT do `JWT_SECRET` de lá, 60 s, uso único, destino só relativo; `lib/ponte-acesso.ts`) e `GET /api/auth/ponte?b=` cria a sessão normal e cai no destino (liberado no middleware; auditoria `ponte_bilhete` e `login` "Entrou pela ponte"). Sem conta ATIVA lá com o MESMO e-mail = 404. Aqui: `GET /api/ficha/:pacienteId` (sessão daqui) pede o bilhete com o e-mail de quem está logado (`pedirAcesso` em `lib/vittamed.ts`; o navegador nunca vê o token) e redireciona; se o VittaMed não conhece o e-mail, abre a ficha comum (ele pede o login). Os botões **Ficha ↗** (Pacientes) e **Ficha no VittaMed ↗** (faixa da conversa) apontam pra `/api/ficha/<id>`. Regra: cada pessoa precisa de conta nos dois sistemas com o mesmo e-mail; o que ela pode ver no VittaMed segue o perfil DE LÁ.

## ✨ Premium, estilo iOS (16/12, ordem do dono: "quero uma coisa premium, chique, igual um iOS; no chat um som chique voltado do iOS; efeitos; seja caprichoso")

- `lib/som.ts`: sininho de mensagem nova gerado no navegador (WebAudio, dois sinos de vidro E6→B6 com harmônicos, sem arquivo e sem serviço de fora), no máximo 1 a cada 1,2 s; toque curto e baixo ao enviar; o 1º toque na página acorda o áudio (regra dos navegadores). 🔔/🔕 no topo da lista (`localStorage vc_som`, lido com `useSyncExternalStore`). Aba escondida: o título vira "(N) Nova mensagem". Balões entram com a mola do iMessage (`.vc-balao-entra`), a bolinha de não lidas respira ao mudar (`.vc-respira`); tudo some com `prefers-reduced-motion`. Texto novo de tela: nunca "robô", nunca jargão; cada acabamento novo segue o iOS (mola, vidro, sem cor fixa).

## Telas (primeira versão)

- **Conversas** (`/painel/conversas`, `components/chat/`): lista com 📥 Leads · 💼 Minha carteira · 👥 Meu setor/Equipe · ✅ Resolvidas, busca por nome, VC-0001 ou telefone; conversa aberta (`?c=<id>`) com balões no jeito do WhatsApp (✓ ✓✓ azul), faixa do anúncio de origem, Assumir, Transferir (com setor e recado), Resolver, nome do cliente no toque, nota interna amarela, responder/citar, reação, gravar e ouvir antes de enviar, anexar foto/vídeo/PDF, modelo fora das 24h, `/` pras respostas prontas. No celular, uma tela de cada vez e a cápsula some com a conversa aberta.
- **Respostas prontas** (`/painel/respostas`): a gestão e a supervisão cadastram; todo mundo usa.
- **Equipe** (`/painel/equipe`, só direção): criar acesso com senha provisória, papel, setores, cor, nova provisória, desligar (inativa + senha aleatória; nada apagado).
- **WhatsApp** (`/painel/conexao`, só direção): envio ligado/modo de teste/desligado, o número e a qualidade na Meta, o conversor de áudio, o que falta configurar e o passo a passo. Nunca mostra token.

## Testes

- `testes/chat-ui.cjs` (23 checagens num Chromium de verdade, banco NOVO, `VITTACONSULT_DEMO=true`): login sem nada preenchido, troca de senha obrigatória, fila, abrir, assumir, texto com ✓✓ ao vivo e a resposta simulada, gravar/ouvir/enviar áudio (microfone falso do Chromium) e o áudio de volta, PDF, nota interna, carteira, tema escuro, equipe com senha provisória, tela do WhatsApp, supervisora no celular (caixa de escrever dentro da tela, cápsula escondida) e o lead com dona sumindo da fila dos outros; console sem erro. Postgres local em `/var/tmp/vcpg` (porta 5499). O cabeçalho do arquivo diz como rodar.
- Antes de commitar: `npx tsc --noEmit`, `npx eslint src` (as regras do React 19 pegam `setState` em efeito e impureza na renderização: use `useSyncExternalStore` ou inicializador preguiçoso) e `npm run build`. **O build não pega erro de execução**: rode o teste de tela.

## Decisões do dono e o que ficou em aberto (16/12)

- Tecnologia e visual: os do VittaGestão ("gostei muito da parte do front"). Stack do VittaHub (Express + React) NÃO foi usada.
- Modo de teste mockado: feito (acima).
- Em aberto, perguntado ao dono: nome final (o repositório é `vittaconsult`); número do WhatsApp (novo só de consultas, ou o 7016 do VittaHub, que hoje manda tudo pro VittaHub); se agenda, caixa e prontuário ficam no VittaMed (ponte só de leitura) ou entram aqui; quem é quem na equipe; régua de bônus/metas; Instagram Direct.
- Feito em 16/12: a ponte com o VittaMed, o cartão oficial de agendamento, os Clientes em Potencial, a ficha já logada e o acabamento premium (acima). Próximas etapas sugeridas (pela ordem dos prompts do dono): anúncio de origem com a arte; auditoria rica; Instagram.

## Armadilhas conhecidas

- Sandbox sem rede externa: `prisma db push` não roda localmente (por isso o `migrar.ts`); o Chromium do Playwright vem pré-instalado (`require('playwright')`).
- `lib/migrar.ts` e `prisma/schema.prisma` precisam andar juntos.
- Os componentes do chat injetam estilo pelo Tailwind; cor fixa só em `vc-nota` e `vc-fundo-chat` (no fim do `globals.css`, com a versão escura). Não use `dark:` do Tailwind nem `bg-white`: use o papel (`bg-superficie`, `bg-preenche`).
- O `Suspense` em volta do `MenuLateral` e do `Inbox` existe porque usam `useSearchParams` (sem ele o build reclama).
- O Buffer do Node não entra direto no `Bytes` do Prisma 7: use `paraBytes()` (`lib/conversas.ts`).

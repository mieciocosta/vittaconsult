# Guia de UX do VittaConsult

Pra quem desenha, desenvolve, testa e prioriza (UX, dev, QA e PO). Nasceu em 16/12/2026 do pedido do dono: *"vários campos truncando em todo o sistema, formulário feio; uma das vantagens que quero desse sistema é ser intuitivo e evitar digitar muito, pois o atendimento tem que ser rápido, prático e eficiente"*.

## 1. Os três princípios (o PO prioriza por eles)

1. **Toque, não digite.** Se existe uma lista do que a pessoa pode escolher (paciente do VittaMed, serviço, profissional, data, horário, forma de pagamento, setor), ela TOCA num chip. Digitar é só pra exceção, atrás de um chip "＋ Outro". Meta: um cartão de agendamento inteiro sem abrir o teclado.
2. **Chega preenchido.** A tela abre com o que o sistema já sabe (o próximo atendimento do VittaMed, o último cartão que circulou, o nome do cliente, hoje). A atendente confere, não cadastra.
3. **Nada corta, nada estoura.** Texto cortado em botão, rótulo ou chip é bug. Página mais larga que o celular é bug. Campo virando um risco é bug. O teste `testes/ux-ui.cjs` acusa os três em toda tela.

E a regra da casa que não muda: **nada sai pro cliente sozinho**. Todo texto montado vai pra caixa de escrever e a pessoa toca em enviar.

## 1.1 A linha visual: iOS, não GitHub (16/12)

O dono, com o print dos Clientes em Potencial: *"está ficando igual ao GitHub: botões de borda arredondada, botões com nome muito grande; quero uma linha premium, parecida com iOS"*. Daí as regras:

- **Botão é retângulo de canto suave (10 px), não pílula.** Altura 36 px, texto de 1 ou 2 palavras ("Responder", "Usar o cartão", "Nova pessoa"). O nome inteiro vai na dica (`title`).
- **Uma ação principal por linha.** O resto é ÍCONE com dica (`BotaoIcone`) ou mora no menu ⋯ (`MenuAcoes`, o menu de contexto do iOS: vidro, linhas finas, ícone à direita, a ação perigosa em vermelho no fim).
- **A linha inteira abre o item** (conversa, paciente). Não precisa de botão "Abrir".
- **Lista é agrupada** (`.vc-grupo` + `.vc-item`, como os Ajustes do iPhone): um cartão só, linhas separadas por fio fino; atenção é uma marquinha de cor à esquerda (`data-alerta`), não borda grossa.
- **Secundário é tingido** (letra na cor da marca sobre um véu dela), sem borda; **etiqueta** é `.vc-tag` (canto de 6 px), não pílula colorida.
- **Emoji não decora botão.** Ícone de traço fino (`components/icones.tsx`).

## 2. Peças de formulário (o dev usa, não reinventa)

Tudo em `src/components/formulario.tsx`:

| Peça | Quando usar | Nunca |
|---|---|---|
| `Campo` (rótulo + dica + erro) | em VOLTA de todo campo | placeholder como rótulo: some quando a pessoa digita |
| `Escolhas` (chips) | 2 a ~15 opções, uma escolhida; `limpar` deixa desmarcar | `select` pra menos de 6 opções |
| `Segmento` (iOS) | 2 a 4 opções que dividem a largura (clínica / residência) | mais de 4 (corta no celular) |
| `Contador` (− n ＋) | número pequeno: parcelas, quantidade | campo de digitar número |
| `Etapa` (1 · Quem) | formulário com mais de 5 campos: numera as partes | wizard com "Próximo": mais cliques |
| `.vc-grade` | qualquer conjunto de campos lado a lado | `grid-cols-2` fixo (espreme no celular) |
| `.vc-acoes` | a fileira de botões no pé | `flex` sem `wrap` |
| `BotaoIcone` | ação de rotina numa linha (ficha, abrir, senha) | pílula com frase |
| `MenuAcoes` (⋯) | ações raras ou perigosas (tirar da lista, desligar) | fileira de 5 botões |
| `Entrada` / `maxLength` | TODO campo de digitar, com o número de `lib/limites.ts` | campo sem limite |
| máscara (`lib/mascaras.ts`) | CPF, telefone, dinheiro (digita 35000 = 350,00), CPF ou e-mail | o usuário digitar pontos e traços |

Regras de CSS que valem pra tudo (fim do `globals.css`, bloco "FORMULÁRIOS QUE NÃO CORTAM"):
- `.campo` tem `min-width: 0`, reticências e 42 px de altura; `date`/`time` têm 150 px no mínimo.
- `.vc-grade` abre quantas colunas cabem de 220 px e quebra linha sozinha.
- `.grid > *` tem `min-width: 0`: um `truncate` dentro de um cartão não estica a página.
- `.vc-chip` quebra linha quando o texto é longo (nunca reticências num chip).

## 3. Como cada tela deve se comportar

- **Formulário**: rótulo em cima, dica embaixo em cinza, erro em vermelho no lugar da dica. Obrigatório é o padrão; o opcional é que leva a palavra "opcional" ao lado do rótulo. O botão principal fica desligado até dar pra salvar, e o rodapé diz o que falta ("Falta preencher: o horário").
- **Lista** (conversas, pacientes, potenciais): nome em uma linha com `truncate` (corte DE PROPÓSITO, o único aceito), ações em `.vc-acoes`; no celular as ações descem pra linha de baixo (`basis-full sm:basis-auto`).
- **Folha** (modal): no celular sobe de baixo, no computador fica no meio; Esc fecha; a prévia do que vai pro cliente fica sempre à vista no computador (coluna fixa à direita).
- **Texto de tela**: português simples, sem jargão ("Onde vai ser", não "Local do atendimento"); sem travessão; emoji só pra guiar o olho no início do rótulo.

## 4. Checklist de QA (antes de dizer que a tela está pronta)

1. `npx tsc --noEmit && npx eslint src && npm run build` (o build NÃO pega erro de execução).
2. `node testes/ux-ui.cjs`: abre as 13 telas em celular (390), tablet (820) e computador (1380) e acusa corte, estouro, campo estreito e **campo sem limite de caracteres**. Tem que terminar em ✅. Exceção justificada = `data-ux-ok="motivo"` no elemento.
3. Contar toques: o caminho feliz do cartão de agendamento com dado do VittaMed = 1 toque (abrir) + 1 toque (pôr na caixa) + 1 toque (enviar). Sem dado do VittaMed, nenhum campo além de Cliente e, se for o caso, "Outro", pede teclado.
4. Celular de verdade (ou `isMobile` no Chromium): a caixa de escrever e o botão principal da folha ficam dentro da tela com o teclado fechado.
5. Tema escuro: rótulo, dica e chip selecionado continuam legíveis (as cores vêm dos tokens; não use `bg-white` nem `dark:`).

## 5. Como medir se melhorou (PO)

- Toques e campos digitados por cartão enviado (meta: 0 campos digitados quando o VittaMed já sabe).
- Problemas que o `ux-ui.cjs` acusa por release (meta: 0).
- Tempo entre abrir a conversa e o cartão ir pra caixa (olhar na Auditoria: `abriu_conversa` → `enviou_cartao`).

## 6. Histórico

- 16/12 (2ª rodada): linha iOS no lugar da cara de GitHub (botões de canto de 10 px e rótulo curto, `BotaoIcone`, `MenuAcoes`, listas agrupadas em Potenciais, Pacientes e Equipe); limite em todo campo (`lib/limites.ts`, o servidor usa os mesmos números com `cabe`) e máscaras (`lib/mascaras.ts`); menu lateral que recolhe (`vc_menu_recolhido`). Por ordem do dono, daqui pra frente as mudanças são SÓ no VittaConsult.

- 16/12: nasce o guia. Cartão de agendamento refeito em 4 etapas de toque (paciente, data, horário, serviço, profissional e profissional vêm do VittaMed; `GET /api/agenda-opcoes`); Equipe em cartões; Respostas com atalho nascido do título; Transferir com recados prontos; teste `ux-ui.cjs` achou e consertou Pacientes e Anúncios estourando no celular.

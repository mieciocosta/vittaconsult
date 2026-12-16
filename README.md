# VittaConsult

O CRM de WhatsApp do setor de **Consultas e Terapias** da Vittalis Saúde (São Luís-MA). Os leads chegam pelo WhatsApp oficial da Meta e a equipe conversa aqui, no jeito do WhatsApp: texto, áudio, foto, vídeo e PDF, com fila de leads, carteira de cada atendente, transferência e notas internas.

Mesma tecnologia e visual do VittaGestão: Next.js 16, React 19, Tailwind 4, Prisma 7 + PostgreSQL, visual iOS no claro e no escuro, app instalável.

## Rodar

```bash
cp .env.example .env   # preencha DATABASE_URL e AUTH_SECRET
npm install
npm run dev
```

Num banco novo nasce só a conta da direção (`miecio@vittalissaude.com.br`, senha `VITTACONSULT_SENHA_INICIAL` ou a padrão do projeto); a troca é obrigatória no 1º acesso. O resto da equipe entra pela tela **Equipe**.

## Modo de teste

`VITTACONSULT_DEMO=true` sem a API da Meta configurada: clientes fictícios, a Meta simulada (entregue, lida, o cliente responde e devolve áudio) e um lead novo de tempos em tempos. Nada sai pra WhatsApp nenhum.

## Ligar o WhatsApp oficial

Preencha no Railway `WHATSAPP_PROVIDER=meta`, `META_ACCESS_TOKEN`, `META_PHONE_NUMBER_ID`, `META_WABA_ID`, `META_APP_SECRET` e `META_VERIFY_TOKEN`, e aponte o webhook da Meta pra `https://<endereço>/api/webhook/whatsapp`. O passo a passo está na tela **WhatsApp** (só a direção vê).

As regras de negócio, as decisões do dono e as lições que custaram caro estão em `AGENTS.md`.

## Ponte com o VittaMed

O paciente, a agenda, as sessões e os planos nascem no VittaMed; o VittaConsult só lê (de 10 em 10 minutos) pra mostrar ao lado de cada conversa. Variáveis no Railway: `VITTAMED_API_URL` e `INTEGRACAO_TOKEN` (a mesma chave nos dois projetos). Contrato em `docs/integracao-vittamed.md`.

O auto deploy do Railway precisa estar ligado em Settings → Source; com ele, cada push na `main` entra no ar em ~3 min.

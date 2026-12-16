# Ponte VittaMed → VittaConsult (e VittaHub)

Leitura **somente**, servidor a servidor. Quem chama é o outro sistema, com o header
`x-integracao-token` igual ao `INTEGRACAO_TOKEN` daqui (16+ caracteres). Sem o token
forte no ambiente nenhuma rota responde (403). O middleware libera `/api/integracao/*`
da sessão de usuário porque a autenticação é por token.

Regra de ouro: **do VittaMed sai só o que o relacionamento precisa**. Prontuário,
evolução, diagnóstico, receita, CPF, valores pagos e comprovantes ficam aqui.

| Rota | O que devolve |
|---|---|
| `GET /api/integracao/status` | `{ ok, sistema: "vittamed", hoje, pacientes, profissionais, planos_ativos }` |
| `GET /api/integracao/profissionais` | `itens[]`: `id, nome, perfil, especialidades[], cor, ativo` |
| `GET /api/integracao/pacientes?desde=&pagina=&por=` | `total, pagina, por, itens[]`: `id, nome, nascimento (AAAA-MM-DD), sexo, responsavel, telefone (de contato, só dígitos), telefone_paciente, bairro, cidade, classificacao, profissional_responsavel_id, profissionais_junto[], em_acompanhamento, tem_foto, ativo, criado_em, atualizado_em`. `desde` (ISO) traz só quem mudou depois. |
| `GET /api/integracao/atendimentos?de=&ate=` | agenda no período (máx. 180 dias; padrão −60/+60 dias): `id, paciente_id, profissional_id, data, hora, hora_fim, tipo, nome_tipo, status (agendado, confirmado, em_atendimento, finalizado, faltou, cancelado), presenca (presente, reposicao, falta, cancelada ou null), sessao_numero, local, setor (consultas/terapias/vacinas), especialidade, atualizado_em` |
| `GET /api/integracao/planos?todos=1` | planos terapêuticos (ativos; `todos=1` traz os encerrados): `id, paciente_id, profissional_id, titulo, especialidade, total_sessoes, feitas, restantes, acabando, frequencia_semanal, inicio, fim, status, local, atualizado_em`. `feitas` usa a MESMA régua da tela de sessões (só presente e reposição consomem). |
| `GET /api/integracao/agenda?data=&setor=` | a agenda do dia (já existia, lida pelo VittaHub) |

Datas são o dia de São Luís (UTC-3). Erro = `{ error }` com 403 (token) ou 500.

## Entrada pela ponte (16/12): `POST /api/integracao/acesso`

Pra "Ficha no VittaMed" do VittaConsult abrir JÁ LOGADA. Servidor a servidor (mesmo `x-integracao-token`), corpo `{ "email": "...", "destino": "/pacientes/123", "origem": "vittaconsult" }`.
Devolve `{ "url": "https://.../api/auth/ponte?b=<bilhete>", "valida_s": 60 }`: o bilhete é um JWT assinado com o `JWT_SECRET` daqui, 60 s, uso único, destino só relativo. O navegador da pessoa abre a `url`, ganha a sessão normal (`createSession`) e cai no destino. Sem conta ATIVA com o mesmo e-mail = 404 (nada é criado). Auditoria: `ponte_bilhete` ao emitir e `login` ("Entrou pela ponte") ao usar.

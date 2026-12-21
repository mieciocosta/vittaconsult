import { prisma } from "./prisma";

/**
 * Migracao idempotente rodada no boot do servidor (src/instrumentation.ts).
 *
 * Mesma estrategia do VittaGestão e do VittaHub: o container sobe e ja tem
 * que atender, sem passo de CLI que possa quebrar o deploy.
 *
 * Regra: SO comandos idempotentes (IF NOT EXISTS / DO block). Nunca DROP.
 * Mexeu no prisma/schema.prisma, acrescente aqui o ALTER correspondente.
 */
const COMANDOS = [
  `DO $$ BEGIN CREATE TYPE "Papel" AS ENUM ('MASTER','GESTAO','SUPERVISAO','ATENDENTE'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
  `DO $$ BEGIN CREATE TYPE "Setor" AS ENUM ('CONSULTAS','TERAPIAS'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
  `DO $$ BEGIN CREATE TYPE "StatusConversa" AS ENUM ('ABERTA','RESOLVIDA'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
  `DO $$ BEGIN CREATE TYPE "Direcao" AS ENUM ('ENTRADA','SAIDA'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
  `DO $$ BEGIN CREATE TYPE "TipoMensagem" AS ENUM ('TEXTO','IMAGEM','AUDIO','VIDEO','DOCUMENTO','FIGURINHA','LOCALIZACAO','CONTATO','MODELO','BOTAO','NOTA','SISTEMA','NAO_SUPORTADA'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
  `DO $$ BEGIN CREATE TYPE "StatusMensagem" AS ENUM ('RECEBIDA','PENDENTE','ENVIADA','ENTREGUE','LIDA','FALHOU'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,

  `CREATE TABLE IF NOT EXISTS usuarios (
     id TEXT PRIMARY KEY,
     nome TEXT NOT NULL,
     email TEXT NOT NULL UNIQUE,
     "senhaHash" TEXT NOT NULL,
     papel "Papel" NOT NULL DEFAULT 'ATENDENTE',
     setores "Setor"[] NOT NULL DEFAULT '{}',
     cor TEXT NOT NULL DEFAULT '#0a9ea8',
     ativo BOOLEAN NOT NULL DEFAULT true,
     "senhaTrocadaEm" TIMESTAMP(3),
     "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
   );`,
  `ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS "emailVittamed" TEXT`,
  `ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS "importadoDe" TEXT`,

  `CREATE TABLE IF NOT EXISTS contatos (
     id TEXT PRIMARY KEY,
     "waId" TEXT NOT NULL UNIQUE,
     codigo SERIAL UNIQUE,
     nome TEXT,
     "nomeManual" BOOLEAN NOT NULL DEFAULT false,
     email TEXT,
     observacoes TEXT,
     "optOut" BOOLEAN NOT NULL DEFAULT false,
     "optOutEm" TIMESTAMP(3),
     "anuncioId" TEXT,
     "anuncioTitulo" TEXT,
     "anuncioTexto" TEXT,
     "anuncioUrl" TEXT,
     "ctwaClid" TEXT,
     "anuncioEm" TIMESTAMP(3),
     "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
   );`,

  `CREATE TABLE IF NOT EXISTS conversas (
     id TEXT PRIMARY KEY,
     "contatoId" TEXT NOT NULL UNIQUE REFERENCES contatos(id) ON DELETE CASCADE,
     setor "Setor",
     "setorManual" BOOLEAN NOT NULL DEFAULT false,
     "responsavelId" TEXT REFERENCES usuarios(id) ON DELETE SET NULL,
     "assumidaEm" TIMESTAMP(3),
     status "StatusConversa" NOT NULL DEFAULT 'ABERTA',
     "naoLidas" INTEGER NOT NULL DEFAULT 0,
     "ultimaMensagemEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
     "ultimaPrevia" TEXT,
     "ultimaDirecao" "Direcao",
     "ultimaDoClienteEm" TIMESTAMP(3),
     "primeiraRespostaEm" TIMESTAMP(3),
     etiquetas TEXT[] NOT NULL DEFAULT '{}',
     "criadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
   );`,
  `CREATE INDEX IF NOT EXISTS conversas_responsavel_idx ON conversas("responsavelId");`,
  `CREATE INDEX IF NOT EXISTS conversas_ultima_idx ON conversas("ultimaMensagemEm");`,

  `CREATE TABLE IF NOT EXISTS midias (
     id TEXT PRIMARY KEY,
     mime TEXT NOT NULL,
     nome TEXT,
     tamanho INTEGER NOT NULL,
     dados BYTEA NOT NULL,
     "derivadaDe" TEXT,
     "criadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
   );`,
  `CREATE INDEX IF NOT EXISTS midias_derivada_idx ON midias("derivadaDe");`,

  `CREATE TABLE IF NOT EXISTS mensagens (
     id TEXT PRIMARY KEY,
     "conversaId" TEXT NOT NULL REFERENCES conversas(id) ON DELETE CASCADE,
     direcao "Direcao" NOT NULL,
     tipo "TipoMensagem" NOT NULL,
     texto TEXT,
     "midiaId" TEXT REFERENCES midias(id) ON DELETE SET NULL,
     "arquivoNome" TEXT,
     "waId" TEXT UNIQUE,
     status "StatusMensagem" NOT NULL,
     erro TEXT,
     "autorId" TEXT,
     "autorNome" TEXT,
     "respostaA" TEXT,
     "reacaoCliente" TEXT,
     "reacaoEquipe" TEXT,
     dados JSONB,
     editada BOOLEAN NOT NULL DEFAULT false,
     apagada BOOLEAN NOT NULL DEFAULT false,
     "criadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
   );`,
  `CREATE INDEX IF NOT EXISTS mensagens_conversa_idx ON mensagens("conversaId", "criadaEm");`,

  `CREATE TABLE IF NOT EXISTS respostas_rapidas (
     id TEXT PRIMARY KEY,
     atalho TEXT NOT NULL UNIQUE,
     titulo TEXT NOT NULL,
     texto TEXT NOT NULL,
     setor "Setor",
     "criadaPorId" TEXT,
     "criadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
   );`,

  `CREATE TABLE IF NOT EXISTS auditoria (
     id TEXT PRIMARY KEY,
     "usuarioId" TEXT,
     acao TEXT NOT NULL,
     alvo TEXT,
     detalhes JSONB,
     "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
   );`,
  `CREATE INDEX IF NOT EXISTS auditoria_criado_idx ON auditoria("criadoEm");`,

  `CREATE TABLE IF NOT EXISTS configuracoes (
     chave TEXT PRIMARY KEY,
     valor JSONB NOT NULL,
     "atualizadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
   );`,
  /* ─── Ponte com o VittaMed (somente leitura) ─────────────────────────── */
  `CREATE TABLE IF NOT EXISTS profissionais (
     id TEXT PRIMARY KEY,
     "externoId" INTEGER NOT NULL UNIQUE,
     nome TEXT NOT NULL,
     perfil TEXT,
     especialidades TEXT[] NOT NULL DEFAULT '{}',
     cor TEXT,
     ativo BOOLEAN NOT NULL DEFAULT true,
     "atualizadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
   );`,
  `CREATE TABLE IF NOT EXISTS pacientes (
     id TEXT PRIMARY KEY,
     "externoId" INTEGER UNIQUE,
     origem TEXT NOT NULL DEFAULT 'VITTAMED',
     nome TEXT NOT NULL,
     nascimento DATE,
     sexo TEXT,
     responsavel TEXT,
     telefone TEXT,
     "telefonePaciente" TEXT,
     bairro TEXT,
     cidade TEXT,
     classificacao TEXT,
     "profissionalId" TEXT REFERENCES profissionais(id) ON DELETE SET NULL,
     "emAcompanhamento" BOOLEAN NOT NULL DEFAULT false,
     ativo BOOLEAN NOT NULL DEFAULT true,
     "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
     "atualizadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
   );`,
  `CREATE INDEX IF NOT EXISTS pacientes_telefone_idx ON pacientes(telefone);`,
  `CREATE INDEX IF NOT EXISTS pacientes_nome_idx ON pacientes(nome);`,
  `CREATE TABLE IF NOT EXISTS atendimentos (
     id TEXT PRIMARY KEY,
     "externoId" INTEGER NOT NULL UNIQUE,
     "pacienteId" TEXT NOT NULL REFERENCES pacientes(id) ON DELETE CASCADE,
     "profissionalId" TEXT REFERENCES profissionais(id) ON DELETE SET NULL,
     dia DATE NOT NULL,
     hora TEXT NOT NULL,
     "horaFim" TEXT,
     tipo TEXT NOT NULL,
     "nomeTipo" TEXT NOT NULL,
     status TEXT NOT NULL,
     presenca TEXT,
     "sessaoNumero" INTEGER,
     local TEXT,
     setor TEXT,
     especialidade TEXT,
     "atualizadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
   );`,
  `CREATE INDEX IF NOT EXISTS atendimentos_paciente_dia_idx ON atendimentos("pacienteId", dia);`,
  `CREATE INDEX IF NOT EXISTS atendimentos_dia_idx ON atendimentos(dia);`,
  `CREATE TABLE IF NOT EXISTS planos (
     id TEXT PRIMARY KEY,
     "externoId" INTEGER NOT NULL UNIQUE,
     "pacienteId" TEXT NOT NULL REFERENCES pacientes(id) ON DELETE CASCADE,
     "profissionalId" TEXT REFERENCES profissionais(id) ON DELETE SET NULL,
     titulo TEXT NOT NULL,
     especialidade TEXT,
     "totalSessoes" INTEGER,
     feitas INTEGER NOT NULL DEFAULT 0,
     restantes INTEGER,
     acabando BOOLEAN NOT NULL DEFAULT false,
     inicio DATE,
     fim DATE,
     status TEXT NOT NULL,
     local TEXT,
     "atualizadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
   );`,
  `CREATE INDEX IF NOT EXISTS planos_paciente_idx ON planos("pacienteId");`,
  // Clientes em Potencial (16/12): a equipe tira quem nao e potencial
  `ALTER TABLE conversas ADD COLUMN IF NOT EXISTS "potencialFora" BOOLEAN NOT NULL DEFAULT false;`,
  `ALTER TABLE conversas ADD COLUMN IF NOT EXISTS "etapa" TEXT;`,
  // 📣 Anuncio de origem com a arte (16/12)
  `ALTER TABLE contatos ADD COLUMN IF NOT EXISTS "anuncioFotoId" TEXT;`,
  `ALTER TABLE contatos ADD COLUMN IF NOT EXISTS "anuncioTipo" TEXT;`,
  `ALTER TABLE contatos ADD COLUMN IF NOT EXISTS "anuncioMensagem" TEXT;`,
  `ALTER TABLE contatos ADD COLUMN IF NOT EXISTS "anuncioToques" INTEGER NOT NULL DEFAULT 0;`,
  `ALTER TABLE contatos ADD COLUMN IF NOT EXISTS "anuncioUltimoId" TEXT;`,
  `ALTER TABLE contatos ADD COLUMN IF NOT EXISTS "anuncioUltimoEm" TIMESTAMP(3);`,
  `CREATE TABLE IF NOT EXISTS anuncio_toques (
    id TEXT PRIMARY KEY, "contatoId" TEXT NOT NULL REFERENCES contatos(id) ON DELETE CASCADE,
    "anuncioId" TEXT, titulo TEXT, texto TEXT, url TEXT, tipo TEXT, "ctwaClid" TEXT, mensagem TEXT,
    "waMsgId" TEXT UNIQUE, "fotoId" TEXT, quando TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  );`,
  `CREATE INDEX IF NOT EXISTS anuncio_toques_contato_idx ON anuncio_toques("contatoId");`,
  `CREATE INDEX IF NOT EXISTS anuncio_toques_anuncio_idx ON anuncio_toques("anuncioId");`,
  `CREATE INDEX IF NOT EXISTS anuncio_toques_quando_idx ON anuncio_toques(quando);`,
  // 🔎 Auditoria rica (16/12): internet e aparelho em cada passo
  `ALTER TABLE auditoria ADD COLUMN IF NOT EXISTS ip TEXT;`,
  `CREATE TABLE IF NOT EXISTS meta_bloqueios (
     id TEXT PRIMARY KEY,
     codigo TEXT NOT NULL,
     motivo TEXT NOT NULL,
     "finalFone" TEXT,
     origem TEXT,
     "usuarioId" TEXT,
     "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
   );`,
  `CREATE INDEX IF NOT EXISTS meta_bloqueios_criado_idx ON meta_bloqueios("criadoEm");`,
  `ALTER TABLE auditoria ADD COLUMN IF NOT EXISTS aparelho TEXT;`,
  `CREATE INDEX IF NOT EXISTS auditoria_usuario_criado_idx ON auditoria("usuarioId", "criadoEm");`,
  `CREATE TABLE IF NOT EXISTS anuncios (
    "adId" TEXT PRIMARY KEY, nome TEXT, conjunto TEXT, campanha TEXT, titulo TEXT, legenda TEXT, status TEXT,
    "fotoId" TEXT, "criativoId" TEXT, "atualizadoEm" TIMESTAMP(3), erro TEXT, "erroEm" TIMESTAMP(3)
  );`,
];

export async function migrar() {
  for (const sql of COMANDOS) {
    await prisma.$executeRawUnsafe(sql);
  }
}

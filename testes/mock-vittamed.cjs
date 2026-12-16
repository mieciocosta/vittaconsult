/*
 * VittaMed SIMULADO pra testar a ponte sem o sistema de verdade: serve o
 * contrato de docs/integracao-vittamed.md com dados FICTICIOS (pacientes
 * "Exemplo", telefones 559890000000x que nao existem).
 *
 *   PORTA=5711 TOKEN=chave-de-teste-com-16-mais node testes/mock-vittamed.cjs
 */
const http = require("node:http");
const PORTA = Number(process.env.PORTA || 5711);
const TOKEN = process.env.TOKEN || "chave-de-teste-com-16-mais";
const hoje = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
const dia = (n) => new Date(new Date(`${hoje}T12:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10);
const ano = Number(hoje.slice(0, 4));
const agora = new Date().toISOString();
// a sessão de HOJE fica sempre à frente do relógio de São Luís (de madrugada as 16:00 já passaram e a faixa mostrava "Último")
const horaSLZ = new Date(Date.now() - 3 * 3600000).getUTCHours();
const horaHoje = horaSLZ >= 16 ? (horaSLZ >= 22 ? "23:50" : "22:30") : "16:00";

const profissionais = [
  { id: 1, nome: "Dra. Camila Exemplo", perfil: "neuropediatra", especialidades: ["Neuropediatria"], cor: "#5856d6", ativo: true },
  { id: 2, nome: "Fga. Beatriz Exemplo", perfil: "fonoaudiologa", especialidades: ["Fonoaudiologia"], cor: "#ff8a00", ativo: true },
];
const pacientes = [
  { id: 501, nome: "Miguel Exemplo", nascimento: `${ano - 3}-05-20`, sexo: "M", responsavel: "Mariana Exemplo", telefone: "5598900000001", telefone_paciente: null, bairro: "Calhau", cidade: "São Luís", classificacao: "em acompanhamento", profissional_responsavel_id: 1, profissionais_junto: [], em_acompanhamento: true, tem_foto: false, ativo: true, criado_em: agora, atualizado_em: agora },
  { id: 502, nome: "Laura Exemplo", nascimento: `${ano - 5}-01-08`, sexo: "F", responsavel: "Juliana Exemplo", telefone: "5598900000003", telefone_paciente: null, bairro: "Olho d'Água", cidade: "São Luís", classificacao: "em acompanhamento", profissional_responsavel_id: 2, profissionais_junto: [1], em_acompanhamento: true, tem_foto: false, ativo: true, criado_em: agora, atualizado_em: agora },
  { id: 503, nome: "Pedro Exemplo", nascimento: `${ano - 9}-09-30`, sexo: "M", responsavel: "Sem conversa Exemplo", telefone: "5598977777777", telefone_paciente: null, bairro: "Turu", cidade: "São Luís", classificacao: null, profissional_responsavel_id: 1, profissionais_junto: [], em_acompanhamento: false, tem_foto: false, ativo: true, criado_em: agora, atualizado_em: agora },
];
const atendimentos = [
  { id: 7001, paciente_id: 501, profissional_id: 1, data: dia(-30), hora: "09:00", hora_fim: "09:40", tipo: "consulta", nome_tipo: "Consulta", status: "finalizado", presenca: "presente", sessao_numero: null, local: "clínica", setor: "consultas", especialidade: "Neuropediatria", atualizado_em: agora },
  { id: 7002, paciente_id: 501, profissional_id: 1, data: dia(2), hora: "11:00", hora_fim: null, tipo: "retorno", nome_tipo: "Retorno", status: "confirmado", presenca: null, sessao_numero: null, local: "clínica", setor: "consultas", especialidade: "Neuropediatria", atualizado_em: agora },
  { id: 7003, paciente_id: 502, profissional_id: 2, data: dia(-7), hora: "16:00", hora_fim: null, tipo: "sessao", nome_tipo: "Sessão", status: "faltou", presenca: "falta", sessao_numero: 3, local: "clínica", setor: "terapias", especialidade: "Fonoaudiologia", atualizado_em: agora },
  { id: 7004, paciente_id: 502, profissional_id: 2, data: dia(0), hora: horaHoje, hora_fim: null, tipo: "sessao", nome_tipo: "Sessão", status: "agendado", presenca: null, sessao_numero: 4, local: "clínica", setor: "terapias", especialidade: "Fonoaudiologia", atualizado_em: agora },
];
const planos = [
  { id: 9001, paciente_id: 502, profissional_id: 2, titulo: "Pacote de fonoaudiologia · 8 sessões", especialidade: "Fonoaudiologia", total_sessoes: 8, feitas: 3, restantes: 5, acabando: false, frequencia_semanal: 1, inicio: dia(-30), fim: null, status: "ativo", local: "clínica", atualizado_em: agora },
];

let chamadas = 0;
const bilhetes = [];
http
  .createServer((req, res) => {
    const u = new URL(req.url, "http://x");
    const json = (code, body) => {
      res.writeHead(code, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    };
    if (u.pathname === "/__chamadas") return json(200, { chamadas, bilhetes });
    // a entrada pela ponte: o navegador chega aqui com o bilhete e "cai na ficha"
    if (u.pathname === "/api/auth/ponte") {
      const b = u.searchParams.get("b");
      const bi = bilhetes.find((x) => x.b === b);
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      return res.end(bi ? `<h1 id="ficha">Ficha ${bi.destino} aberta para ${bi.email}</h1>` : `<h1 id="login">Login do VittaMed (bilhete invalido)</h1>`);
    }
    if (req.headers["x-integracao-token"] !== TOKEN) return json(401, { erro: "token inválido" });
    chamadas++;
    // conferir CPF/e-mail + senha (a entrada do VittaConsult pela senha do VittaMed); conta FICTICIA de teste
    if (u.pathname === "/api/integracao/conferir-acesso" && req.method === "POST") {
      let corpo = ""; req.on("data", (c) => (corpo += c));
      return req.on("end", () => {
        chamadas++;
        const { login, senha } = JSON.parse(corpo || "{}");
        const l = String(login || "").toLowerCase();
        if (l === "12345678909" && senha === "Senha-Vittamed-Ficticia-1") return json(200, { ok: true, usuario: { id: 1, nome: "Miecio Teste", email: null, cpf: "12345678909", perfil: "admin" } });
        if (l === "55566677788" && senha === "Senha-Vittamed-Ficticia-4") return json(200, { ok: true, usuario: { id: 20, nome: "Dr. Medico Teste", email: null, cpf: "55566677788", perfil: "medico" } });
        if (l === "11122233396" && senha === "Senha-Vittamed-Ficticia-5") return json(200, { ok: true, usuario: { id: 10, nome: "Carla Coordenação Teste", email: "carla.teste@exemplo.com.br", cpf: "11122233396", perfil: "coordenacao" } });
        if (l === "1234567890" && senha === "Senha-Vittamed-Ficticia-3") return json(200, { ok: true, usuario: { id: 7, nome: "Dez Digitos Teste", email: null, cpf: "1234567890", perfil: "recepcao" } });
        if (l === "98765432100" && senha === "Senha-Vittamed-Ficticia-2") return json(200, { ok: true, usuario: { id: 9, nome: "Jesseca Teste", email: null, cpf: "98765432100", perfil: "recepcao" } });
        if (l === "12345678909" || l === "98765432100" || l === "1234567890" || l === "55566677788" || l === "11122233396") return json(401, { erro: "Senha não confere com a do VittaMed.", motivo: "senha" });
        return json(401, { erro: "Não há conta no VittaMed com este CPF/e-mail.", motivo: "conta" });
      });
    }
    if (u.pathname === "/api/integracao/acesso" && req.method === "POST") {
      let corpo = "";
      req.on("data", (c) => (corpo += c));
      return req.on("end", () => {
        const { login, destino } = JSON.parse(corpo || "{}");
        const email = String(login || "");
        // como o VittaMed de verdade: CPF (11 digitos) ou e-mail
        if (!/@/.test(email) && (email.replace(/\D/g, "").length < 8 || email.replace(/\D/g, "").length > 14)) return json(400, { erro: "Login obrigatório: o CPF (11 dígitos) ou o e-mail da conta no VittaMed." });
        if (/semconta/.test(email)) return json(404, { erro: "Não há conta ativa no VittaMed com este e-mail." });
        if (/^00000000000$/.test(email)) return json(404, { erro: "Não há conta ativa no VittaMed com este CPF." });
        const b = `bilhete-${Date.now()}-${bilhetes.length}`;
        bilhetes.push({ b, email, destino });
        json(200, { url: `http://localhost:${PORTA}/api/auth/ponte?b=${b}`, valida_s: 60 });
      });
    }
    if (u.pathname === "/api/integracao/status") return json(200, { ok: true, sistema: "vittamed", hoje, pacientes: pacientes.length, profissionais: profissionais.length, planos_ativos: planos.length });
    if (u.pathname === "/api/integracao/profissionais") return json(200, { itens: profissionais });
    if (u.pathname === "/api/integracao/pacientes") return json(200, { total: pacientes.length, pagina: 1, por: 300, itens: pacientes });
    if (u.pathname === "/api/integracao/atendimentos") return json(200, { de: u.searchParams.get("de"), ate: u.searchParams.get("ate"), itens: atendimentos });
    if (u.pathname === "/api/integracao/planos") return json(200, { itens: planos });
    // equipe que NAO e profissional de saude (ficticia); o medico fica de fora, como no VittaMed de verdade
    if (u.pathname === "/api/integracao/usuarios") return json(200, { ok: true, total: 4, itens: [
      { id: 1, nome: "Miecio Teste", email: null, cpf: "12345678909", perfil: "admin", ativo: true },
      { id: 9, nome: "Jesseca Teste", email: null, cpf: "98765432100", perfil: "recepcao", ativo: true },
      { id: 10, nome: "Carla Coordenação Teste", email: "carla.teste@exemplo.com.br", cpf: "11122233396", perfil: "coordenacao", ativo: true },
      { id: 11, nome: "Antiga Teste", email: null, cpf: "22233344405", perfil: "recepcao", ativo: false },
    ] });
    json(404, { erro: "rota desconhecida" });
  })
  .listen(PORTA, () => console.log(`VittaMed simulado na ${PORTA}`));

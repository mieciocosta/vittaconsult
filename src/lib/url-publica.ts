/**
 * O endereço PÚBLICO do VittaConsult, pra montar redirecionamentos.
 * Lição de 16/12 (print do dono com "0.0.0.0:8080/painel/ficha"): no Railway o
 * `req.url` chega com o endereço interno do contêiner, e o navegador não abre.
 * Ordem: APP_URL (Variables do Railway) → cabeçalhos do proxy (x-forwarded-*)
 * → Host → o que veio no pedido.
 */
export function urlPublica(req: Request): string {
  const env = (process.env.APP_URL ?? "").trim().replace(/\/+$/, "");
  if (/^https?:\/\//.test(env)) return env;
  const h = req.headers;
  const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "").split(",")[0].trim();
  if (host && !/^(0\.0\.0\.0|127\.0\.0\.1|localhost)(:\d+)?$/.test(host)) {
    const proto = (h.get("x-forwarded-proto") ?? "https").split(",")[0].trim();
    return `${proto}://${host}`;
  }
  return new URL(req.url).origin;
}

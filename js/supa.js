// Cliente mínimo do Supabase (Auth, tabelas, Storage e Functions) usando só fetch.
// Sem biblioteca externa: funciona offline depois do primeiro acesso e não depende de CDN.
export class ApiError extends Error { constructor(m, status, code) { super(m); this.status = status; this.code = code; } }
const PT = [[/invalid login/i, "E-mail ou senha incorretos."], [/not confirmed/i, "Confirme seu e-mail antes de entrar (veja a caixa de entrada)."], [/already (been )?registered/i, "Este e-mail já tem cadastro."], [/password.*(short|weak|least|characters)/i, "Senha fraca: use pelo menos 8 caracteres."], [/rate limit|too many|security purposes/i, "Muitas tentativas. Espere alguns minutos."], [/valid email|invalid.*email/i, "E-mail inválido."], [/jwt expired/i, "Sessão expirada."]];
const pt = m => (PT.find(([r]) => r.test(m)) || [0, m])[1];
const enc = encodeURIComponent;

export function createApi({ url, key, fetch: f = (...a) => globalThis.fetch(...a), ls = globalThis.localStorage, now = Date.now }) {
  const SK = "lifecontrol-session"; let sess = null, refreshing = null;
  try { sess = JSON.parse(ls.getItem(SK)); } catch (e) {}
  const keep = s => { sess = s; try { s ? ls.setItem(SK, JSON.stringify(s)) : ls.removeItem(SK); } catch (e) {} };
  const toSession = j => j && j.access_token ? { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at ? j.expires_at * 1000 : now() + (j.expires_in || 3600) * 1000, user: { id: j.user && j.user.id, email: j.user && j.user.email } } : null;
  async function raw(path, { method = "GET", body, token, headers = {}, blob } = {}) {
    let r;
    try { r = await f(url + path, { method, headers: { apikey: key, ...(token ? { Authorization: "Bearer " + token } : {}), ...(body !== undefined && !blob ? { "Content-Type": "application/json" } : {}), ...headers }, body: body === undefined ? undefined : blob ? body : JSON.stringify(body) }); }
    catch (e) { const x = new ApiError("Sem conexão com a internet.", 0, "network"); x.cause = e; throw x; }
    if (!r.ok) { let j = {}; try { j = await r.json(); } catch (e) {} throw new ApiError(pt(String(j.msg || j.message || j.error_description || j.error || "Erro " + r.status)), r.status, j.error_code || (typeof j.code === "string" ? j.code : "http")); }
    return r;
  }
  const json = async r => { const t = await r.text(); return t ? JSON.parse(t) : null; };
  function refresh() {
    if (!sess || !sess.refresh_token) return Promise.reject(new ApiError("Sessão expirada. Entre novamente.", 401, "auth"));
    return refreshing || (refreshing = (async () => {
      try { keep(toSession(await json(await raw("/auth/v1/token?grant_type=refresh_token", { method: "POST", body: { refresh_token: sess.refresh_token } })))); }
      catch (e) { if (e.code === "network") throw e; keep(null); throw new ApiError("Sessão expirada. Entre novamente.", 401, "auth"); }
      finally { refreshing = null; }
    })());
  }
  async function authed(path, opts = {}) {
    if (!sess) throw new ApiError("Não autenticado.", 401, "auth");
    if (sess.expires_at - now() < 60000) await refresh();
    try { return await raw(path, { ...opts, token: sess.access_token }); }
    catch (e) { if (e.status === 401) { await refresh(); return raw(path, { ...opts, token: sess.access_token }); } throw e; }
  }
  return {
    session: () => sess, user: () => sess && sess.user, refresh,
    async signUp(email, password, redirect) {
      const j = await json(await raw("/auth/v1/signup" + (redirect ? "?redirect_to=" + enc(redirect) : ""), { method: "POST", body: { email, password } }));
      const s = toSession(j); if (s) { keep(s); return { signedIn: true }; } return { needsConfirm: true };
    },
    async signIn(email, password) { keep(toSession(await json(await raw("/auth/v1/token?grant_type=password", { method: "POST", body: { email, password } })))); return sess; },
    async signOut() { try { if (sess) await raw("/auth/v1/logout", { method: "POST", token: sess.access_token }); } catch (e) {} keep(null); },
    recover: (email, redirect) => raw("/auth/v1/recover" + (redirect ? "?redirect_to=" + enc(redirect) : ""), { method: "POST", body: { email } }),
    // Links dos e-mails (confirmação/recuperação) chegam em #access_token=...&type=...
    parseHash(h) { const p = new URLSearchParams(String(h || "").replace(/^#/, "")); return p.get("access_token") ? { access_token: p.get("access_token"), refresh_token: p.get("refresh_token"), expires_in: +p.get("expires_in") || 3600, type: p.get("type") } : null; },
    async adopt(t) { const u = await json(await raw("/auth/v1/user", { token: t.access_token })); keep(toSession({ ...t, user: u })); return sess; },
    updatePassword: (password, token) => raw("/auth/v1/user", { method: "PUT", token, body: { password } }),
    // ---- dados ----
    async pullRecords(since) {
      const s = since ? new Date(Date.parse(since) - 5000).toISOString() : "1970-01-01T00:00:00Z"; // sobreposição de 5 s (aplicação é idempotente)
      return json(await authed(`/rest/v1/records?select=id,kind,data,deleted,updated_at,server_ts&server_ts=gt.${enc(s)}&order=server_ts.asc&limit=1000`));
    },
    async upsert(recs) { return json(await authed("/rest/v1/rpc/upsert_records", { method: "POST", body: { p: recs } })); },
    // ---- arquivos (bucket privado "anexos"; pasta = id do usuário) ----
    upload: (path, blob, mime) => authed("/storage/v1/object/anexos/" + path, { method: "POST", body: blob, blob: true, headers: { "Content-Type": mime || "application/octet-stream", "x-upsert": "false" } }),
    async download(path) { return (await authed("/storage/v1/object/authenticated/anexos/" + path)).blob(); },
    remove: path => authed("/storage/v1/object/anexos/" + path, { method: "DELETE" }),
    // ---- notificações push ----
    savePush: s => authed("/rest/v1/push_subscriptions?on_conflict=endpoint", { method: "POST", body: s, headers: { Prefer: "resolution=merge-duplicates,return=minimal" } }),
    deletePush: ep => authed("/rest/v1/push_subscriptions?endpoint=eq." + enc(ep), { method: "DELETE" }),
    // ---- função de IA (backend seguro) ----
    async ai(body) { return json(await authed("/functions/v1/life-ai", { method: "POST", body })); },
  };
}

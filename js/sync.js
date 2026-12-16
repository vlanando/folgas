// Motor de sincronização: busca mudanças da nuvem, envia as locais e resolve conflitos.
// Regras: (1) cada registro tem horário de edição (_u); vence a edição mais recente.
// (2) a versão local derrotada é guardada em "Conflitos" (nada some em silêncio).
// (3) enviar o mesmo registro duas vezes não duplica (chave única no servidor).
export function createSync({ store, api, onStatus = () => {}, interval = 45000 }) {
  let busy = false, again = false, fails = 0, timer = null, debounce = null, status = "idle", started = false;
  const set = (s, m) => { status = s; onStatus(s, m); };
  async function pull() {
    let n = 0, max = store.meta().lastPull;
    for (let i = 0; i < 50; i++) {
      const rows = await api.pullRecords(max);
      rows.forEach(r => { store.applyRemote(r); if (!max || r.server_ts > max) max = r.server_ts; n++; });
      if (rows.length < 1000) break;
    }
    store.setLastPull(max); return n;
  }
  async function push() {
    const d = store.dirty(); let behind = false;
    const recs = d.up.map(x => ({ id: x.key, kind: x.kind, data: x.data, deleted: false, u: x.data._u || 1, h: x.h }))
      .concat(d.del.map(x => ({ id: x.key, kind: x.key.split(":")[0], data: {}, deleted: true, u: x.u, tomb: 1 })));
    for (let i = 0; i < recs.length; i += 200) {
      const part = recs.slice(i, i + 200), res = await api.upsert(part.map(({ id, kind, data, deleted, u }) => ({ id, kind, data, deleted, u })));
      const ok = new Set((res && res.ok) || []);
      part.forEach(r => { if (ok.has(r.id)) store.ack(r.id, r.h, !!r.tomb); });
      if (res && res.rejected && res.rejected.length) behind = true; // servidor tem versão mais nova: busca de novo
    }
    return behind;
  }
  async function run() {
    if (busy) { again = true; return status; }
    busy = true; set("syncing");
    try {
      await pull(); const behind = await push(); if (behind) { await pull(); await push(); }
      fails = 0; set("ok", new Date().toISOString());
    } catch (e) {
      fails++;
      if (e.code === "auth") set("auth", e.message); else if (e.code === "network" || (typeof navigator !== "undefined" && navigator.onLine === false)) set("offline", e.message); else set("error", e.message);
      if (started && e.code !== "auth") { clearTimeout(timer); timer = setTimeout(run, Math.min(300000, 5000 * 2 ** Math.min(fails, 6))); }
    } finally { busy = false; }
    if (again) { again = false; return run(); }
    return status;
  }
  const kick = () => { clearTimeout(debounce); debounce = setTimeout(run, 1500); };
  return {
    run, kick, status: () => status,
    start() {
      if (started) return; started = true; store.onSave(kick);
      if (typeof window !== "undefined") { window.addEventListener("online", run); document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") run(); }); }
      setInterval(() => { if (typeof document === "undefined" || document.visibilityState !== "hidden") run(); }, interval);
      return run();
    },
    pending: () => { const d = store.dirty(); return d.up.length + d.del.length; },
  };
}

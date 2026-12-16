// Banco local do LIFE CONTROL (offline primeiro) com rastreamento de mudanças para sincronização.
// As telas só usam get()/save(); a sincronização (sync.js) lê dirty()/ack()/applyRemote().
import { toast } from "./ui.js";

const BASE = "lifecontrol-v1";
export const CATS = ["Pessoal", "Trabalho", "Estudos", "Financeiro", "Saúde", "Outros"];
export const PRIO = ["Baixa", "Média", "Alta"];
export const REC = [["none", "Não repete"], ["daily", "Todo dia"], ["weekly", "Toda semana"], ["monthly", "Todo mês"]];
export const ITEM_COLL = ["tasks", "events", "work", "study", "fin", "fgoals", "goals", "life", "ideas", "attach"]; // listas de registros com id
const META = ["folgas", "settings", "log", "notif"]; // blocos únicos sincronizados como um registro cada

export const pad = n => String(n).padStart(2, "0");
export const iso = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
export const parse = s => { const [a, b, c] = s.split("-").map(Number); return new Date(a, b - 1, c); };
export const add = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
export const today = () => iso(new Date());
export const weekStart = s => add(s, -((parse(s).getDay() + 6) % 7)); // semana começa na segunda
export const uid = () => (globalThis.crypto && crypto.randomUUID) ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36);

function h53(s) { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return 4294967296 * (2097151 & b) + (a >>> 0); }
export const hashOf = v => h53(JSON.stringify(v, (k, x) => k === "_u" ? undefined : x)).toString(36);

// Garante a estrutura de todas as coleções (dados antigos, restaurados ou incompletos).
export function normalize(v) {
  ITEM_COLL.concat(["log", "conflicts"]).forEach(k => { if (!Array.isArray(v[k])) v[k] = []; });
  ITEM_COLL.forEach(k => { v[k] = v[k].filter(x => x && typeof x === "object" && x.id); });
  const f = v.folgas || {};
  v.folgas = {
    people: Array.isArray(f.people) && f.people.length ? f.people.map(String) : ["Gaby", "Matheus", "Ana"],
    task: typeof f.task === "string" && f.task ? f.task : "Limpeza dos carrinhos",
    days: f.days && typeof f.days === "object" ? f.days : {},
  };
  Object.keys(v.folgas.days).forEach(k => { const d = v.folgas.days[k] || {}; v.folgas.days[k] = { f: Array.isArray(d.f) ? d.f : [], c: !!d.c, t: d.t || "" }; });
  v.settings = v.settings && typeof v.settings === "object" ? v.settings : {};
  v.notif = v.notif && typeof v.notif === "object" ? v.notif : {};
  v._mu = v._mu && typeof v._mu === "object" ? v._mu : {};
  return v;
}

export function createStore(ls) {
  let KEY = BASE, db, meta, listeners = [], warned = false;
  const rd = k => { try { return JSON.parse(ls.getItem(k)); } catch (e) { return null; } };
  const wr = (k, v) => { try { ls.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  function readLegacy() { const v = rd("folgas-v1") || rd("folgas-pub"); return v && v.days ? v : null; }

  function load() {
    let raw = null, v = null;
    try { raw = ls.getItem(KEY); v = JSON.parse(raw); } catch (e) {}
    const okv = v && Array.isArray(v.tasks);
    if (raw && !okv) { try { ls.setItem(KEY + "-corrompido-" + Date.now(), raw); } catch (e) {} } // nunca sobrescreve dado ilegível sem cópia
    db = normalize(okv ? v : { folgas: KEY === BASE ? readLegacy() : null });
    meta = rd(KEY + "-meta") || {};
    meta.seen = meta.seen || {}; meta.synced = meta.synced || {}; meta.tomb = meta.tomb || {}; meta.lastPull = meta.lastPull || "";
    track(); return db;
  }
  function snapshot() { // chave -> {kind, id, data}
    const m = {};
    ITEM_COLL.forEach(k => db[k].forEach(it => { m[k + ":" + it.id] = { kind: k, id: it.id, data: it }; }));
    META.forEach(n => { m["meta:" + n] = { kind: "meta", id: n, data: { v: db[n] } }; });
    return m;
  }
  // Marca o horário de edição (_u) dos itens que mudaram e registra exclusões.
  function track() {
    const now = Date.now(), snap = snapshot();
    for (const key in snap) {
      const s = snap[key], h = hashOf(s.data);
      if (meta.seen[key] !== h) { if (s.kind === "meta") db._mu[s.id] = now; else s.data._u = now; meta.seen[key] = h; delete meta.tomb[key]; }
      else if (s.kind !== "meta" && !s.data._u) s.data._u = now;
    }
    for (const key in meta.seen) if (!snap[key]) { meta.tomb[key] = now; delete meta.seen[key]; }
  }
  function persist() { return wr(KEY, db) && wr(KEY + "-meta", meta); }
  function save() {
    track();
    const ok = persist();
    if (!ok && !warned) { warned = true; toast("Não foi possível salvar neste navegador. Copie um backup em Mais."); }
    listeners.forEach(f => { try { f(); } catch (e) {} });
    return ok;
  }
  const A = {
    get: () => db,
    save,
    onSave: f => { listeners.push(f); },
    key: () => KEY,
    // Troca para os dados de um usuário (ou volta ao modo local com uid vazio).
    use(uid) { KEY = uid ? "lifecontrol-u-" + uid : BASE; return load(); },
    hasData(k) { const v = rd(k || KEY); return !!(v && Array.isArray(v.tasks) && ITEM_COLL.some(c => (v[c] || []).length)); },
    localData: () => { const v = rd(BASE); return v && Array.isArray(v.tasks) ? v : null; },
    adopt(v) { db = normalize(JSON.parse(JSON.stringify(v))); meta.seen = {}; meta.synced = {}; meta.tomb = {}; meta.lastPull = ""; save(); return db; },
    dropUser(uid) { ["", "-meta"].forEach(s => { try { ls.removeItem("lifecontrol-u-" + uid + s); } catch (e) {} }); },
    markBackup() { db.lastBackup = today(); save(); },
    legacyAvailable: () => !!readLegacy(),
    importLegacy() { const v = readLegacy(); if (!v) return false; db.folgas = normalize({ folgas: v }).folgas; save(); return true; },
    // Restaurar backup: guarda antes uma cópia de segurança do estado atual.
    replace(v) {
      if (!v || typeof v !== "object" || !Array.isArray(v.tasks)) return false;
      try { ls.setItem(KEY + "-antes-de-restaurar-" + Date.now(), JSON.stringify(db)); } catch (e) {}
      db = normalize(JSON.parse(JSON.stringify(v))); return save() || true;
    },
    // ---- sincronização ----
    meta: () => meta,
    dirty() {
      track();
      const snap = snapshot(), up = [], del = [];
      for (const key in snap) if (meta.synced[key] !== meta.seen[key]) { const s = snap[key]; up.push({ key, kind: s.kind, h: meta.seen[key], data: s.kind === "meta" ? { v: s.data.v, _u: db._mu[s.id] || 1 } : s.data }); }
      for (const key in meta.tomb) del.push({ key, u: meta.tomb[key] });
      return { up, del };
    },
    ack(key, h, tomb) { if (tomb) { delete meta.tomb[key]; delete meta.synced[key]; } else meta.synced[key] = h; persist(); },
    setLastPull(t) { meta.lastPull = t; persist(); },
    // Aplica um registro vindo da nuvem. Retorna "applied" | "same" | "skipped" | "conflict".
    applyRemote(r) {
      const [kind, ...rest] = r.id.split(":"), id = rest.join(":"), ru = Date.parse(r.updated_at) || 0, key = r.id;
      const dirty = k => meta.synced[k] !== meta.seen[k], stash = (k, data) => db.conflicts.push({ id: uid(), kind: k, key, title: (data && (data.title || data.name)) || key, data, at: new Date().toISOString() });
      if (kind === "meta") {
        if (!META.includes(id)) return "skipped";
        const rv = r.data && r.data.v, h = hashOf({ v: rv });
        if (hashOf({ v: db[id] }) === h) { meta.synced[key] = meta.seen[key] = h; persist(); return "same"; }
        const lu = db._mu[id] || 0; let res = "applied";
        if (dirty(key)) { if (lu >= ru) return "skipped"; stash("meta:" + id, { title: id, v: db[id] }); res = "conflict"; }
        db[id] = rv; db._mu[id] = ru; normalize(db); meta.seen[key] = meta.synced[key] = hashOf({ v: db[id] }); persist(); return res;
      }
      if (!ITEM_COLL.includes(kind)) return "skipped";
      const arr = db[kind], i = arr.findIndex(x => x.id === id), local = i >= 0 ? arr[i] : null;
      if (r.deleted) {
        if (local) { if (dirty(key) && (local._u || 0) > ru) return "skipped"; arr.splice(i, 1); }
        delete meta.seen[key]; delete meta.synced[key]; delete meta.tomb[key]; persist(); return "applied";
      }
      const data = { ...r.data, id, _u: ru }, h = hashOf(data);
      if (!local && meta.tomb[key] && meta.tomb[key] > ru) return "skipped"; // apagado aqui depois da última edição remota
      let res = "applied";
      if (local) {
        if (hashOf(local) === h) { local._u = ru; meta.seen[key] = meta.synced[key] = h; persist(); return "same"; }
        if (dirty(key)) { if ((local._u || 0) >= ru) return "skipped"; stash(kind, local); res = "conflict"; }
        arr[i] = data;
      } else arr.push(data);
      meta.seen[key] = meta.synced[key] = h; persist(); return res;
    },
    // ---- regras de datas (dependem dos dados) ----
    occurs(it, d) {
      if (!it.date || d < it.date) return false;
      if (!it.rec || it.rec === "none") return d === it.date;
      if (it.rec === "daily") return true;
      const a = parse(it.date), b = parse(d);
      return it.rec === "weekly" ? a.getDay() === b.getDay() : a.getDate() === b.getDate();
    },
    eventsOn: d => db.events.filter(e => A.occurs(e, d)).sort((a, b) => (a.time || "").localeCompare(b.time || "")),
    conflicts(d) {
      const mins = t => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
      const endOf = e => { let x = e.end ? mins(e.end) : mins(e.time) + 60; if (x <= mins(e.time)) x += 1440; return x; };
      const l = A.eventsOn(d).filter(e => e.time), out = [];
      for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const a = l[i], b = l[j]; if (mins(b.time) < endOf(a) && mins(a.time) < endOf(b)) out.push([a, b]); }
      return out;
    },
    // Concluir tarefa: recorrente avança para a próxima data; as demais ficam concluídas.
    toggleTask(t) {
      if (!t) return;
      const nextDate = () => { if (t.rec === "daily") return add(t.date || today(), 1); if (t.rec === "weekly") return add(t.date || today(), 7); const d = parse(t.date || today()); d.setMonth(d.getMonth() + 1); return iso(d); };
      if (t.status === "done") { t.status = "todo"; const i = db.log.lastIndexOf(t.doneAt); if (i >= 0) db.log.splice(i, 1); delete t.doneAt; }
      else { db.log.push(today()); if (t.rec && t.rec !== "none") t.date = nextDate(); else { t.status = "done"; t.doneAt = today(); } }
      save();
    },
  };
  load();
  return A;
}

// Instância padrão usada pelo app (o restante do código importa estas funções).
const D = createStore(globalThis.localStorage || { getItem: () => null, setItem() {}, removeItem() {} });
export const store = D;
export const get = () => D.get(), save = () => D.save(), occurs = (a, b) => D.occurs(a, b), eventsOn = d => D.eventsOn(d), conflicts = d => D.conflicts(d);
export const toggleTask = t => D.toggleTask(t), replace = v => D.replace(v), markBackup = () => D.markBackup();
export const legacyAvailable = () => D.legacyAvailable(), importLegacy = () => D.importLegacy();

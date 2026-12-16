// Regras de lembretes (sem DOM, sem rede). O MESMO arquivo roda no navegador (Central de notificações)
// e na função do servidor "send-reminders" (cópia em supabase/functions/_shared). Mantenha as duas iguais.
export const DEFAULT_PREFS = {
  tz: "America/Sao_Paulo", dailyTime: "08:00", summary: false,
  quiet: { on: true, from: "22:00", to: "07:00" },
  cats: { events: { on: true, lead: 30 }, tasks: { on: true, lead: 30 }, study: { on: true, lead: 1440 }, bills: { on: true, lead: 1440 }, goals: { on: true, lead: 10080 }, life: { on: true, lead: 1440 } },
};
export function mergePrefs(p) {
  p = p || {}; const d = DEFAULT_PREFS, cats = {};
  for (const k in d.cats) cats[k] = { ...d.cats[k], ...((p.cats || {})[k] || {}) };
  return { ...d, ...p, quiet: { ...d.quiet, ...(p.quiet || {}) }, cats };
}
const pad = n => String(n).padStart(2, "0");
export function localNow(ms, tz) {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ms)).reduce((o, x) => (o[x.type] = x.value, o), {});
  return { date: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute };
}
const dayNum = d => { const [y, m, dd] = d.split("-").map(Number); return Date.UTC(y, m - 1, dd) / 864e5; };
const wall = (d, min) => dayNum(d) * 1440 + min;   // "minutos de relógio de parede" (ignora fuso/horário de verão)
export const addDays = (d, n) => { const [y, m, dd] = d.split("-").map(Number), t = new Date(Date.UTC(y, m - 1, dd + n)); return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`; };
const hm = t => { const [h, m] = String(t || "0:0").split(":").map(Number); return h * 60 + (m || 0); };
export function occurs(it, d) {
  if (!it.date || d < it.date) return false;
  if (!it.rec || it.rec === "none") return d === it.date;
  if (it.rec === "daily") return true;
  const a = new Date(dayNum(it.date) * 864e5), b = new Date(dayNum(d) * 864e5);
  return it.rec === "weekly" ? a.getUTCDay() === b.getUTCDay() : a.getUTCDate() === b.getUTCDate();
}
const lastDay = ym => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate();
export const occDate = (t, ym) => t.rec === "monthly" ? ym + "-" + pad(Math.min(+t.date.slice(8, 10) || 1, lastDay(ym))) : t.date;
export const paid = (t, ym) => t.rec === "monthly" ? (t.pm || []).includes(ym) : t.status === "Pago";
export const prog = g => { const s = g.steps || []; return s.length ? s.filter(x => x.d).length / s.length * 100 : 0; };
const YEARLY = ["Aniversário", "Data especial"];
const leadOf = (it, def) => (it.lead !== undefined && it.lead !== "" && !isNaN(+it.lead)) ? +it.lead : def;
const rel = (d, today) => { const n = dayNum(d) - dayNum(today); return n === 0 ? "hoje" : n === 1 ? "amanhã" : n > 1 ? "em " + n + " dias" : "atrasado"; };

function candidates(data, P, today) {
  const out = [], dp = hm(P.dailyTime), C = P.cats;
  const push = (key, fireWall, title, body, tab, kind) => out.push({ key, fireWall, title, body, tab, kind });
  // item com data (e talvez horário): com horário avisa "antecedência" antes; sem horário avisa no horário diário, X dias antes e no dia
  const slot = (kind, key, d, time, lead, title, body, tab) => {
    if (time) push(`${key}:${d}:${lead}`, wall(d, hm(time)) - lead, title, `${body} ${rel(d, today)} às ${time}`, tab, kind);
    else { const days = Math.floor(lead / 1440); for (const n of new Set([days, 0])) push(`${key}:${d}:d${n}`, wall(addDays(d, -n), dp), title, `${body} ${rel(d, today)}`, tab, kind); }
  };
  const dates = [...Array(10)].map((_, i) => addDays(today, i - 1));
  const L = k => (data[k] || []).filter(x => x && x.id);
  if (C.events.on) for (const e of L("events")) if (e.title) for (const d of dates) if (occurs(e, d)) slot("events", "events:" + e.id, d, e.time, leadOf(e, C.events.lead), e.title, "Compromisso", "agenda");
  if (C.tasks.on) for (const t of L("tasks")) {
    if (t.status === "done" || !t.title || !t.date) continue;
    if (t.date < today) push(`tasks:${t.id}:late:${today}`, wall(today, dp), t.title, "Tarefa atrasada desde " + t.date.split("-").reverse().slice(0, 2).join("/"), "tasks", "tasks");
    else slot("tasks", "tasks:" + t.id, t.date, t.time, leadOf(t, C.tasks.lead), t.title, "Tarefa", "tasks");
  }
  if (C.study.on) for (const s of L("study")) if (s.status !== "Concluído" && s.date && s.title && s.date >= today) slot("study", "study:" + s.id, s.date, s.time, s.time ? Math.min(60, C.study.lead) : C.study.lead, (s.kind || "Estudo") + ": " + s.title, s.subject || "Estudos", "study");
  if (C.bills.on) for (const t of L("fin")) {
    if (t.type !== "Despesa" || !t.date || !t.title) continue;
    for (const ym of new Set([today.slice(0, 7), addDays(today, 8).slice(0, 7)])) {
      if (t.rec === "monthly" ? t.date.slice(0, 7) > ym : t.date.slice(0, 7) !== ym) continue;
      const d = occDate(t, ym); if (!paid(t, ym) && d >= today) slot("bills", `fin:${t.id}:${ym}`, d, "", C.bills.lead, t.title, "Conta a pagar:", "fin");
    }
  }
  if (C.goals.on) for (const g of L("goals")) if (g.deadline && g.title && prog(g) < 100 && g.deadline >= today) slot("goals", "goals:" + g.id, g.deadline, "", C.goals.lead, g.title, "Prazo do objetivo", "goals");
  if (C.life.on) for (const x of L("life")) {
    if (!x.date || !x.title) continue;
    const ds = YEARLY.includes(x.kind) ? [today.slice(0, 4), String(+today.slice(0, 4) + 1)].map(y => y + x.date.slice(4)) : [x.date];
    for (const d of ds) if (d >= today) slot("life", `life:${x.id}`, d, "", C.life.lead, x.title, x.kind || "Data especial", "life");
  }
  if (P.summary) {
    const ev = L("events").filter(e => occurs(e, today)).length, tk = L("tasks").filter(t => t.status !== "done" && t.date === today).length;
    if (ev || tk) push(`summary:${today}`, wall(today, dp), "Resumo do dia", `${ev} compromisso(s) e ${tk} tarefa(s) para hoje`, "home", "summary");
  }
  return out;
}
// Reminder fora do horário de silêncio: se cair dentro dele, é adiado para o fim do silêncio.
function quietAdjust(fw, q) {
  if (!q || !q.on) return fw;
  const f = hm(q.from), t = hm(q.to), mod = ((fw % 1440) + 1440) % 1440;
  const inQ = f > t ? (mod >= f || mod < t) : (mod >= f && mod < t);
  return !inQ ? fw : fw - mod + t + (f > t && mod >= f ? 1440 : 0);
}
// Devolve os lembretes que vencem na janela (agora - windowMin, agora]. "data" = {events, tasks, ..., notif:{done,snooze}}.
export function dueReminders(data, { nowMs, tz, prefs, windowMin = 6 }) {
  const P = mergePrefs(prefs), zone = tz || P.tz, n = localNow(nowMs, zone), nowWall = wall(n.date, n.min);
  const done = (data.notif && data.notif.done) || {}, res = [];
  for (const c of candidates(data, P, n.date)) {
    if (done[c.key]) continue;
    const f = quietAdjust(c.fireWall, P.quiet);
    if (f <= nowWall && f > nowWall - windowMin) res.push({ key: c.key, kind: c.kind, title: c.title, body: c.body, tab: c.tab });
  }
  const sn = (data.notif && data.notif.snooze) || {};   // adiados: reaparecem no horário escolhido
  for (const k in sn) { const s = sn[k]; if (s && s.until <= nowMs && s.until > nowMs - windowMin * 60000 && !done[k + "#" + s.until]) res.push({ key: k + "#" + s.until, kind: "snooze", title: s.title, body: s.body, tab: s.tab }); }
  return res;
}

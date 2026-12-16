// LIFE AI (cliente): conversa com a função segura "life-ai" (a chave da IA fica só no servidor).
// A IA NUNCA grava nada sozinha: ela devolve sugestões e você confirma cada uma aqui.
import * as S from "./store.js";
import { esc, toast } from "./ui.js";

let X = {}; export const init = c => { X = c; };
const DATE = /^\d{4}-\d{2}-\d{2}$/, TIME = /^([01]\d|2[0-3]):[0-5]\d$/, REC = ["none", "daily", "weekly", "monthly"];
const str = (v, n = 200) => typeof v === "string" ? v.trim().slice(0, n) : "";
const one = (v, l, d) => l.includes(v) ? v : d;
const date = v => DATE.test(v) ? v : "", time = v => TIME.test(v) ? v : "";
// Valida e normaliza uma sugestão (qualquer campo estranho é descartado).
export function sanitize(type, a) {
  a = a && typeof a === "object" ? a : {}; const title = str(a.title);
  switch (type) {
    case "create_task": return title ? { coll: "tasks", rec: { title, desc: str(a.desc, 1000), cat: one(a.cat, S.CATS, "Pessoal"), prio: one(a.prio, S.PRIO, "Média"), date: date(a.date), time: time(a.time), rec: "none", status: "todo" } } : null;
    case "create_event": return title && date(a.date) ? { coll: "events", rec: { title, desc: str(a.desc, 1000), cat: one(a.cat, S.CATS, "Pessoal"), date: a.date, time: time(a.time), end: time(a.end), rec: one(a.rec, REC, "none") } } : null;
    case "create_idea": return title ? { coll: "ideas", rec: { title: str(a.title, 1000), date: S.today() } } : null;
    case "create_expense": { const v = Number(String(a.value).replace(",", ".")); return title && v > 0 && v < 1e9 && date(a.date) ? { coll: "fin", rec: { title, type: one(a.type, ["Despesa", "Receita"], "Despesa"), value: String(v), date: a.date, cat: str(a.cat, 40) || "Outros", kind: "Variável", rec: "none", status: "Pendente" } } : null; }
    case "create_goal": return title ? { coll: "goals", rec: { title, desc: str(a.desc, 1000), prio: one(a.prio, S.PRIO, "Média"), deadline: date(a.deadline), steps: (Array.isArray(a.steps) ? a.steps : []).slice(0, 20).map(s => str(s, 120)).filter(Boolean).map(t => ({ t, d: false, tk: false })) } } : null;
    case "update_task": case "update_event": {
      const id = str(a.id, 80); if (!id) return null; const p = {};
      if (date(a.date)) p.date = a.date; if (a.time !== undefined && (a.time === "" || time(a.time))) p.time = a.time;
      if (type === "update_event" && a.end !== undefined && (a.end === "" || time(a.end))) p.end = a.end;
      if (type === "update_task") { if (S.PRIO.includes(a.prio)) p.prio = a.prio; if (a.status === "done") p.status = "done"; }
      return Object.keys(p).length ? { coll: type === "update_task" ? "tasks" : "events", id, patch: p } : null;
    }
    default: return null;
  }
}
export function describe(type, s) {
  const r = s.rec || s.patch, when = [r.date, r.time].filter(Boolean).join(" ");
  return ({ create_task: "Criar tarefa", create_event: "Criar compromisso", create_idea: "Guardar ideia", create_expense: "Registrar " + (r.type || "movimentação").toLowerCase(), create_goal: "Criar objetivo", update_task: "Alterar tarefa", update_event: "Alterar compromisso" })[type] + (s.rec ? ": " + r.title : "") + (r.value ? " de R$ " + r.value : "") + (when ? " (" + when + ")" : "") + (s.patch && r.status === "done" ? " (marcar como concluída)" : "");
}
export function apply(type, a) {
  const s = sanitize(type, a); if (!s) throw new Error("Sugestão inválida.");
  const db = S.get();
  if (s.rec) { db[s.coll].push({ id: S.uid(), ...s.rec }); S.save(); return; }
  const it = db[s.coll].find(x => x.id === s.id); if (!it) throw new Error("O item não existe mais.");
  if (s.patch.status === "done") { if (it.status !== "done") S.toggleTask(it); delete s.patch.status; }
  Object.assign(it, s.patch); S.save();
}
const chat = []; let busy = false;
const EX = ["Quais são minhas prioridades de amanhã?", "Quanto tenho de contas para pagar este mês?", "Organize minha semana.", "Quais tarefas estão atrasadas?", "Quanto falta para alcançar minhas metas?", "Tenho algum conflito de horário esta semana?"];
export function view() {
  if (!X.api) return `<div class="head"><h2>LIFE AI</h2></div><section class="card"><p>O LIFE AI usa seus dados na nuvem e uma função segura no servidor. Configure o Supabase e entre na sua conta (veja CONFIGURACAO.md).</p></section>`;
  return `<div class="head"><h2>LIFE AI</h2></div><section class="card"><div class="chat">${chat.map((m, i) => m.role === "user" ? `<div class="msg u">${esc(m.content)}</div>` : `<div class="msg a">${esc(m.content).replace(/\n/g, "<br>")}${(m.props || []).map((p, j) => `<div class="prop">${esc(p.text)}${p.state ? `<small class="mu"> — ${p.state}</small>` : `<div class="acts" style="justify-content:flex-start"><button class="btn pri" data-act="a:ok" data-m="${i}" data-p="${j}">Confirmar</button><button class="btn" data-act="a:no" data-m="${i}" data-p="${j}">Descartar</button></div>`}</div>`).join("")}</div>`).join("") || '<p class="mu">Pergunte sobre sua rotina. Eu só uso os seus registros e sempre peço confirmação antes de criar ou alterar algo.</p>'}${busy ? '<div class="msg a mu">Pensando...</div>' : ""}</div>
  <div class="chips">${EX.map(e => `<button class="chip" data-act="a:ex" data-t="${esc(e)}">${esc(e)}</button>`).join("")}</div>
  <label class="f"><textarea id="aiq" rows="2" placeholder="Ex.: Tenho que pagar a luz sexta-feira, R$ 150"></textarea></label><button class="btn pri" data-act="a:send"${busy ? " disabled" : ""}>Enviar</button></section>`;
}
async function send(text) {
  text = str(text, 2000); if (!text || busy) return;
  chat.push({ role: "user", content: text }); busy = true; X.render();
  try {
    const hist = chat.slice(-12).map(m => ({ role: m.role, content: m.content }));
    const r = await X.api.ai({ messages: hist, today: S.today(), tz: Intl.DateTimeFormat().resolvedOptions().timeZone });
    const props = (Array.isArray(r.proposals) ? r.proposals : []).map(p => { const s = sanitize(p.type, p.args); return s ? { type: p.type, args: p.args, text: describe(p.type, s) } : null; }).filter(Boolean);
    chat.push({ role: "assistant", content: str(r.reply, 6000) || "Pronto.", props });
  } catch (e) {
    chat.push({ role: "assistant", content: e.code === "network" ? "Sem internet. O LIFE AI precisa de conexão." : e.status === 404 ? "A função do LIFE AI ainda não foi publicada no Supabase (veja CONFIGURACAO.md)." : e.status === 503 || /ANTHROPIC/i.test(e.message) ? "A chave da IA ainda não foi configurada no servidor (veja CONFIGURACAO.md)." : "Não consegui responder agora: " + e.message });
  }
  busy = false; X.render();
}
export function act(a, ds) {
  if (a === "send") { const q = document.getElementById("aiq"); const t = q && q.value; return send(t); }
  if (a === "ex") return send(ds.t);
  const m = chat[+ds.m], p = m && m.props && m.props[+ds.p]; if (!p || p.state) return;
  if (a === "no") { p.state = "descartado"; return X.render(); }
  if (a === "ok") { try { apply(p.type, p.args); p.state = "feito"; toast("Feito."); } catch (e) { p.state = "falhou: " + e.message; } X.render(); }
}

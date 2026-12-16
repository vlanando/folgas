// Resumo inteligente do Dashboard. São regras sobre os seus próprios dados (não é IA):
// prioriza o que exige atenção agora em todas as áreas e mostra um painel por área.
import * as S from "./store.js";
import * as M from "./modules.js";
import { esc } from "./ui.js";

const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const fd = s => { const d = S.parse(s); return DIAS[d.getDay()] + " " + S.pad(d.getDate()) + "/" + S.pad(d.getMonth() + 1); };
const pl = (n, a, b) => n + " " + (n === 1 ? a : b);
const LV = { alert: 0, warn: 1, info: 2 };
const L = k => S.get()[k] || [];

export function insights() {
  const db = S.get(), t = S.today(), now = new Date(), out = [];
  const add = (lv, text, tab) => out.push({ lv, text, tab });
  const todo = db.tasks.filter(x => x.status !== "done");

  const late = todo.filter(x => x.date && x.date < t);
  if (late.length) add("alert", pl(late.length, "tarefa atrasada", "tarefas atrasadas"), "tasks");
  const hi = todo.filter(x => x.date === t && x.prio === "Alta");
  if (hi.length) add("warn", pl(hi.length, "tarefa de alta prioridade hoje", "tarefas de alta prioridade hoje"), "tasks");
  for (let i = 0; i < 7; i++) { const d = S.add(t, i), c = S.conflicts(d); if (c.length) { add("alert", "Conflito de horário em " + (i === 0 ? "hoje" : fd(d)) + ": " + c[0][0].title + " e " + c[0][1].title, "agenda"); break; } }

  const od = M.overdue();
  if (od.length) add("alert", pl(od.length, "conta em atraso", "contas em atraso") + " (" + M.money(M.sumV(od)) + ")", "fin");
  const bl = M.bills(7);
  if (bl.length) add("warn", pl(bl.length, "conta vence", "contas vencem") + " nos próximos 7 dias (" + M.money(M.sumV(bl)) + ")", "fin");
  if (L("fin").length && M.balance(t.slice(0, 7)) < 0) add("warn", "Saldo acumulado negativo: " + M.money(M.balance(t.slice(0, 7))), "fin");

  L("study").filter(x => x.status !== "Concluído" && x.date).forEach(x => {
    const n = M.dd(x.date);
    if (n < 0) add("warn", "Atrasado nos estudos: " + x.title, "study");
    else if (n <= 7 && (x.kind === "Prova" || x.kind === "Entrega" || x.kind === "Trabalho")) add("warn", x.kind + ": " + x.title + (n === 0 ? " é hoje" : n === 1 ? " é amanhã" : " em " + n + " dias"), "study");
  });

  L("goals").forEach(g => {
    const p = M.prog(g);
    if (g.deadline && p < 100) { const n = M.dd(g.deadline); if (n < 0) add("alert", "Objetivo vencido: " + g.title, "goals"); else if (n <= 14 && p < 70) add("warn", "Objetivo \"" + g.title + "\" vence em " + n + " dias (" + Math.round(p) + "% concluído)", "goals"); }
    else if (!(g.steps || []).length && !g.deadline) add("info", "Divida \"" + g.title + "\" em etapas para acompanhar o progresso", "goals");
  });

  L("life").filter(x => x.date).forEach(x => { const n = M.dd(M.nextOcc(x)); if (n >= 0 && n <= 7) add("info", x.title + (n === 0 ? " é hoje" : n === 1 ? " é amanhã" : " em " + n + " dias"), "life"); });

  const w = M.workSum(), dow = (now.getDay() + 6) % 7; // 0 = segunda
  if (dow <= 4 && now.getHours() >= 18 && L("work").length && !L("work").some(r => r.date === t)) add("info", "Registre a jornada de hoje", "work");
  if (dow >= 4 && w.wk < w.meta) add("info", "Faltam " + M.hm(w.meta - w.wk) + " para a meta semanal de trabalho", "work");

  const fh = db.folgas.days[t];
  if (fh && fh.f.length) add("info", "Hoje é folga de " + fh.f.join(" e "), "folgas");
  const open = L("ideas").filter(i => !i.to).length;
  if (open >= 3) add("info", pl(open, "ideia aguardando organização", "ideias aguardando organização"), "ideas");
  const hasData = ["tasks", "events", "fin", "goals", "work", "study", "life"].some(k => L(k).length);
  if (hasData && (!db.lastBackup || M.dd(db.lastBackup) < -30)) add("info", "Copie um backup dos seus dados (menu Mais)", "more");

  if ((db.conflicts || []).length) add("warn", pl(db.conflicts.length, "conflito de edição para revisar", "conflitos de edição para revisar"), "more");
  out.sort((a, b) => LV[a.lv] - LV[b.lv]);
  return out;
}

export function alerts() {
  const l = insights().slice(0, 6);
  return `<section class="card"><h3>Atenção agora</h3>${l.map(i => `<div class="ins ${i.lv}" data-act="nav" data-tab="${i.tab}"><i></i><span>${esc(i.text)}</span><em>›</em></div>`).join("") || '<p class="mu">Tudo em dia. Nada exige sua atenção agora.</p>'}</section>`;
}

export function tiles() {
  const db = S.get(), t = S.today(), hm = new Date().toTimeString().slice(0, 5);
  const todo = db.tasks.filter(x => x.status !== "done"), ev = S.eventsOn(t);
  const nextEv = ev.find(e => !e.time || e.time >= hm);
  const bal = M.balance(t.slice(0, 7)), cur = M.currentTot(), w = M.workSum();
  const st = L("study").filter(x => x.status !== "Concluído" && x.date >= t && x.date <= S.add(t, 7)).sort((a, b) => a.date.localeCompare(b.date));
  const gs = L("goals").filter(g => M.prog(g) < 100), avg = gs.length ? Math.round(gs.reduce((s, g) => s + M.prog(g), 0) / gs.length) : 0;
  const lf = L("life").filter(x => x.date).map(x => ({ x, n: M.dd(M.nextOcc(x)) })).filter(o => o.n >= 0).sort((a, b) => a.n - b.n)[0];
  const nf = Object.keys(db.folgas.days).filter(k => k >= t && db.folgas.days[k].f.length).sort()[0];
  const T = (tab, label, v, sub) => `<button class="tile" data-act="nav" data-tab="${tab}"><small>${label}</small><b>${esc(v)}</b><span>${esc(sub)}</span></button>`;
  return `<div class="tiles">
  ${T("agenda", "Agenda hoje", String(ev.length), nextEv ? (nextEv.time ? nextEv.time + " " : "") + nextEv.title : "Nada agendado")}
  ${T("tasks", "Tarefas hoje", String(todo.filter(x => x.date === t).length), pl(todo.filter(x => x.date && x.date < t).length, "atrasada", "atrasadas"))}
  ${T("work", "Trabalho na semana", M.hm(w.wk), "meta " + M.hm(w.meta))}
  ${T("fin", "Saldo acumulado", M.money(bal), cur.pend > 0 ? M.money(cur.pend) + " a pagar no mês" : "Nada a pagar no mês")}
  ${T("study", "Estudos em 7 dias", String(st.length), st[0] ? st[0].title : "Nada pendente")}
  ${T("goals", "Objetivos", String(gs.length), gs.length ? avg + "% de progresso médio" : "Nenhum em andamento")}
  ${T("life", "Próxima data", lf ? (lf.n === 0 ? "hoje" : lf.n + (lf.n === 1 ? " dia" : " dias")) : "—", lf ? lf.x.title : "Nada registrado")}
  ${T("folgas", "Próxima folga", nf ? fd(nf) : "—", nf ? db.folgas.days[nf].f.join(" e ") : "Nenhuma marcada")}
  ${T("ideas", "Ideias", String(L("ideas").filter(i => !i.to).length), "para organizar")}
  </div>`;
}

// Módulos da fase 2: Trabalho, Estudos, Financeiro, Objetivos, Vida pessoal e Ideias.
// Cada módulo é uma coleção em S.get() (ex.: "work", "fin") com formulário, edição e exclusão genéricos.
import * as S from "./store.js";
import { esc, form, open, toast } from "./ui.js";
import * as A from "./attach.js";
import * as B from "./backup.js";

let X; // contexto do app.js (render, formulários, linhas, ícones)
export const init = c => { X = c; };
const D = () => S.get();
const L = k => D()[k] || (D()[k] = []);
const num = v => Number(String(v ?? "").replace(",", ".")) || 0;
const money = v => num(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const mins = t => { const [h, m] = (t || "0:0").split(":").map(Number); return h * 60 + (m || 0); };
const hm = m => Math.floor(m / 60) + "h" + S.pad(Math.round(m % 60));
const bar = p => `<div class="bar"><i style="width:${Math.max(0, Math.min(100, p))}%"></i></div>`;
const row = (k, it, t, s, r, c) => `<div class="row" data-act="m:e" data-k="${k}" data-id="${it.id}">${c || ""}<div class="t"><b>${t}</b><small>${s}</small></div>${r || ""}</div>`;
const ck = (on, k, id) => `<button class="ck${on ? " on" : ""}" data-act="m:ck" data-k="${k}" data-id="${id}" aria-label="Marcar">${on ? X.ic("chk", 14) : ""}</button>`;
const head = (t, k, lbl, extra = "") => `<div class="head"><h2>${t}</h2>${extra}<button class="btn pri" data-act="m:n" data-k="${k}">${lbl}</button></div>`;
const empty = t => `<p class="mu">${t}</p>`;
const T0 = () => S.today();
const PR = { Alta: 0, "Média": 1, Baixa: 2 };

// ---------- configuração dos formulários ----------
const sel = (name, label, options) => ({ name, label, type: "select", options });
let FM = T0().slice(0, 7); // mês exibido no financeiro
const CFG = {
  work: { nm: "Novo registro de jornada", em: "Editar registro de jornada",
    fields: [{ name: "title", label: "Local de trabalho" }, { name: "date", label: "Data", type: "date", req: 1 }, { name: "in", label: "Entrada", type: "time", req: 1 }, { name: "out", label: "Saída", type: "time", req: 1 }, { name: "brk", label: "Intervalo (minutos)", type: "number" }, { name: "note", label: "Observações", type: "textarea" }],
    def: () => ({ title: (L("work").slice(-1)[0] || {}).title || "", date: T0(), in: "08:00", out: "17:00", brk: 60 }) },
  study: { nm: "Novo item de estudo", em: "Editar item de estudo",
    fields: [{ name: "title", label: "Título" }, { name: "subject", label: "Matéria" }, sel("kind", "Tipo", ["Estudo", "Prova", "Trabalho", "Entrega"]), { name: "date", label: "Data", type: "date" }, { name: "time", label: "Horário", type: "time" }, sel("status", "Situação", ["Pendente", "Concluído"])],
    def: () => ({ kind: "Estudo", status: "Pendente", date: T0() }) },
  fin: { nm: "Nova movimentação", em: "Editar movimentação",
    fields: [{ name: "title", label: "Descrição" }, sel("type", "Tipo", ["Despesa", "Receita"]), { name: "value", label: "Valor (R$)", type: "number", pos: 1 }, { name: "date", label: "Data", type: "date", req: 1 }, sel("cat", "Categoria", ["Salário", "Moradia", "Alimentação", "Transporte", "Contas", "Saúde", "Estudos", "Lazer", "Outros"]), sel("kind", "Gasto", ["Variável", "Fixo"]), sel("rec", "Repetição", [["none", "Única"], ["monthly", "Todo mês"]]), sel("status", "Já foi pago ou recebido? (únicas)", [["Pendente", "Não"], ["Pago", "Sim"]])],
    def: () => ({ type: "Despesa", kind: "Variável", rec: "none", status: "Pendente", cat: "Outros", date: FM === T0().slice(0, 7) ? T0() : FM + "-01" }) },
  fgoals: { nm: "Nova meta de economia", em: "Editar meta de economia",
    fields: [{ name: "title", label: "Meta" }, { name: "target", label: "Valor desejado (R$)", type: "number", pos: 1 }, { name: "saved", label: "Valor já guardado (R$)", type: "number" }, { name: "deadline", label: "Prazo", type: "date" }],
    def: () => ({ saved: 0 }) },
  goals: { nm: "Novo objetivo", em: "Editar objetivo",
    fields: [{ name: "title", label: "Objetivo" }, { name: "desc", label: "Observações", type: "textarea" }, sel("prio", "Prioridade", ["Baixa", "Média", "Alta"]), { name: "deadline", label: "Prazo", type: "date" }, { name: "steps", label: "Etapas (uma por linha)", type: "textarea" }],
    def: () => ({ prio: "Média" }),
    vals: g => ({ ...g, steps: (g.steps || []).map(s => s.t).join("\n") }),
    fix: (v, old) => ({ ...v, steps: String(v.steps || "").split("\n").map(s => s.trim()).filter(Boolean).map(t => { const o = old && (old.steps || []).find(s => s.t === t); return { t, d: !!(o && o.d), tk: !!(o && o.tk) }; }) }) },
  life: { nm: "Novo registro pessoal", em: "Editar registro pessoal",
    fields: [{ name: "title", label: "Título" }, sel("kind", "Tipo", ["Aniversário", "Data especial", "Família", "Relacionamento", "Passeio", "Viagem", "Plano pessoal", "Compromisso importante"]), { name: "date", label: "Data", type: "date", req: 1 }, { name: "notes", label: "Notas", type: "textarea" }],
    def: () => ({ kind: "Aniversário", date: T0() }) },
  ideas: { nm: "Nova ideia", em: "Editar ideia",
    fields: [{ name: "title", label: "Ideia", type: "textarea" }], def: () => ({}) },
};
function edit(k, it, pre, cb) {
  const c = CFG[k];
  if (it) setTimeout(() => A.mount(k, it.id), 0);
  form({
    title: it ? c.em : c.nm, fields: c.fields, values: it ? (c.vals ? c.vals(it) : it) : { ...c.def(), ...pre },
    onSave: v => { const o = c.fix ? c.fix(v, it) : v; if (it) Object.assign(it, o); else L(k).push({ id: S.uid(), ...o }); S.save(); X.render(); if (cb) cb(); },
    onDelete: it && (() => { D()[k] = L(k).filter(x => x !== it); S.save(); A.purge(k, it.id); X.render(); }),
  });
}

// ---------- Trabalho ----------
const worked = r => { let d = mins(r.out) - mins(r.in); if (d < 0) d += 1440; return Math.max(0, d - num(r.brk)); };
const weekHours = () => num(D().settings && D().settings.weekHours) || 44;
function workSum() {
  const t = T0(), ws = S.weekStart(t), we = S.add(ws, 6), a = L("work");
  return { wk: a.filter(r => r.date >= ws && r.date <= we).reduce((s, r) => s + worked(r), 0), mo: a.filter(r => (r.date || "").slice(0, 7) === t.slice(0, 7)).reduce((s, r) => s + worked(r), 0), meta: weekHours() * 60 };
}
function work() {
  const { wk, mo, meta } = workSum(), pct = Math.round(wk / meta * 100);
  const pend = D().tasks.filter(x => x.status !== "done" && x.cat === "Trabalho").slice(0, 4);
  const ev = X.upcoming().filter(([, e]) => e.cat === "Trabalho").slice(0, 4);
  const a = L("work").slice().sort((x, y) => (y.date || "").localeCompare(x.date || ""));
  return head("Trabalho", "work", "Registrar jornada") + `<section class="card"><h3>Jornada semanal</h3><div class="stats"><div class="stat"><small>Esta semana</small><b>${hm(wk)}</b></div><div class="stat"><small>Meta semanal</small><b>${hm(meta)}</b></div><div class="stat"><small>No mês (previsto ${hm(Math.round(meta * new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate() / 7))})</small><b>${hm(mo)}</b></div><div class="stat"><small>${wk >= meta ? "Excedente" : "Faltam"}</small><b>${hm(Math.abs(meta - wk))}</b></div></div>${bar(pct)}<div class="acts" style="justify-content:flex-start"><button class="btn" data-act="m:wmeta">Alterar meta</button><button class="btn" data-act="nav" data-tab="folgas">Ver folgas</button></div></section>
  <section class="card"><h3>Calculadora de jornada</h3><div class="calc"><label class="f"><span>Entrada</span><input type="time" id="wi" value="08:00"></label><label class="f"><span>Saída</span><input type="time" id="wo" value="17:00"></label><label class="f"><span>Intervalo (min)</span><input type="number" id="wb" value="60"></label></div><button class="btn pri" data-act="m:calc">Calcular</button> <b id="wres" class="mu"></b></section>
  <div class="grid2"><section class="card"><h3>Pendências profissionais</h3>${pend.map(X.trow).join("") || empty("Nenhuma tarefa de trabalho pendente.")}</section><section class="card"><h3>Compromissos profissionais</h3>${ev.map(([d, e]) => X.erow(e, d)).join("") || empty("Nenhum compromisso de trabalho próximo.")}</section></div>
  <section class="card"><h3>Histórico de horários</h3>${a.map(r => row("work", r, esc(r.title || "Trabalho"), `${X.fmtD(r.date)} · ${esc(r.in)}–${esc(r.out)} · intervalo ${num(r.brk)} min`, `<span class="tag">${hm(worked(r))}</span>`)).join("") || empty("Nenhum registro ainda.")}</section>`;
}

// ---------- Estudos ----------
function study() {
  const a = L("study"), t = T0(), sub = {};
  a.forEach(x => { const s = x.subject || "Sem matéria"; sub[s] = sub[s] || { n: 0, d: 0 }; sub[s].n++; if (x.status === "Concluído") sub[s].d++; });
  const by = (x, y) => (x.date || "9").localeCompare(y.date || "9") || (x.time || "").localeCompare(y.time || "");
  const r = x => row("study", x, esc(x.title), `${esc(x.subject || "Sem matéria")} · ${x.date ? X.fmtD(x.date) : "Sem data"}${x.time ? " · " + esc(x.time) : ""}`, `<span class="tag ${x.kind === "Prova" ? "Alta" : ""}">${esc(x.kind)}</span>`, ck(x.status === "Concluído", "study", x.id));
  const wk = a.filter(x => x.status !== "Concluído" && x.date >= t && x.date <= S.add(t, 6)).sort(by);
  const rest = a.slice().sort((x, y) => (x.status === "Concluído") - (y.status === "Concluído") || by(x, y));
  return head("Estudos", "study", "Novo item") + `<section class="card"><h3>Progresso por matéria</h3>${Object.entries(sub).map(([s, v]) => `<div style="margin-bottom:10px"><div class="row" style="border:0;padding:0;cursor:default"><div class="t"><b>${esc(s)}</b></div><small class="mu">${v.d}/${v.n}</small></div>${bar(v.d / v.n * 100)}</div>`).join("") || empty("Cadastre provas, trabalhos e sessões de estudo.")}</section>
  <section class="card"><h3>Planejamento da semana</h3>${wk.map(r).join("") || empty("Nada planejado para os próximos 7 dias.")}</section>
  <section class="card"><h3>Todos os itens</h3>${rest.map(r).join("") || empty("Nenhum item cadastrado.")}</section>`;
}

// ---------- Financeiro ----------
// Regras: "Recebido" = receitas marcadas como recebidas; "Pago" = despesas marcadas como pagas.
// "A receber" e "A pagar" são os pendentes. Saldo do mês = recebido − pago. Saldo acumulado soma todos os meses até o exibido.
const shiftM = (ym, n) => { const [y, m] = ym.split("-").map(Number), d = new Date(y, m - 1 + n, 1); return d.getFullYear() + "-" + S.pad(d.getMonth() + 1); };
const lastDay = ym => new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0).getDate();
const inM = (t, ym) => !!t.date && (t.rec === "monthly" ? t.date.slice(0, 7) <= ym : t.date.slice(0, 7) === ym);
const paid = (t, ym) => t.rec === "monthly" ? (t.pm || []).includes(ym) : t.status === "Pago";
export const occDate = (t, ym) => t.rec === "monthly" ? ym + "-" + S.pad(Math.min(+t.date.slice(8, 10) || 1, lastDay(ym))) : t.date;
function tot(ym) {
  const o = { rec: 0, recd: 0, d: 0, dp: 0, l: L("fin").filter(t => inM(t, ym)) };
  o.l.forEach(t => { const v = num(t.value), ok = paid(t, ym); if (t.type === "Receita") { o.rec += v; if (ok) o.recd += v; } else { o.d += v; if (ok) o.dp += v; } });
  o.pend = o.d - o.dp; o.torec = o.rec - o.recd; o.saldo = o.recd - o.dp;
  return o;
}
const firstM = () => L("fin").map(t => (t.date || "").slice(0, 7)).filter(Boolean).sort()[0];
export function balance(ym) { let s = 0, m = firstM(); if (!m || m > ym) return 0; for (let i = 0; m <= ym && i < 600; i++, m = shiftM(m, 1)) s += tot(m).saldo; return s; }
export function overdue() {
  const t = T0(), out = []; let m = firstM(); if (!m) return out;
  for (let i = 0; m <= t.slice(0, 7) && i < 600; i++, m = shiftM(m, 1)) L("fin").filter(x => x.type === "Despesa" && inM(x, m) && !paid(x, m) && occDate(x, m) < t).forEach(x => out.push({ x, date: occDate(x, m) }));
  return out;
}
export function bills(n) {
  const t = T0(), e = S.add(t, n), out = [];
  [...new Set([t.slice(0, 7), e.slice(0, 7)])].forEach(m => L("fin").filter(x => x.type === "Despesa" && inM(x, m) && !paid(x, m)).forEach(x => { const d = occDate(x, m); if (d >= t && d <= e) out.push({ x, date: d }); }));
  return out;
}
export const sumV = a => a.reduce((s, o) => s + num(o.x.value), 0);
export const currentTot = () => tot(T0().slice(0, 7));
function fin() {
  const o = tot(FM), [y, m] = FM.split("-").map(Number), t = T0();
  const label = new Date(y, m - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const ms = [...Array(6)].map((_, i) => shiftM(FM, i - 5)), T = ms.map(tot), mx = Math.max(1, ...T.flatMap(x => [x.rec, x.d]));
  const cats = {}; o.l.filter(x => x.type === "Despesa").forEach(x => { const c = x.cat || "Outros"; cats[c] = (cats[c] || 0) + num(x.value); });
  const cl = Object.entries(cats).sort((a, b) => b[1] - a[1]);
  const lines = o.l.slice().sort((a, b) => occDate(a, FM).localeCompare(occDate(b, FM))).map(x => {
    const pd = paid(x, FM), rc = x.type === "Receita", dt = occDate(x, FM), late = !rc && !pd && dt < t;
    const st = pd ? (rc ? "recebida" : "paga") : rc ? "a receber" : late ? "em atraso" : "a pagar";
    return row("fin", x, esc(x.title), `dia ${esc(dt.slice(8))} · ${esc(x.cat || "")} · ${esc(x.kind || "")}${x.rec === "monthly" ? " · mensal" : ""} · <span class="${late ? "bad" : ""}">${st}</span>`, `<b class="${rc ? "okc" : "bad"}${pd ? "" : " pend"}">${rc ? "+" : "−"}${money(x.value)}</b>`, ck(pd, "fin", x.id));
  });
  const gl = L("fgoals").map(g => {
    const p2 = num(g.target) ? num(g.saved) / num(g.target) * 100 : 0, left = g.deadline ? Math.max(1, Math.ceil((S.parse(g.deadline) - new Date()) / 2629800000)) : 0;
    const need = left && num(g.target) > num(g.saved) ? ` · guardar ${money((num(g.target) - num(g.saved)) / left)}/mês` : "";
    return `<div class="gw">${row("fgoals", g, esc(g.title), `${money(g.saved)} de ${money(g.target)}${g.deadline ? " · prazo " + X.fmtD(g.deadline) : ""}${need}`, `<span class="tag">${Math.round(p2)}%</span>`)}${bar(p2)}</div>`;
  });
  const sd = (l, v, c = "") => `<div class="stat"><small>${l}</small><b class="${c}">${money(v)}</b></div>`;
  return head("Financeiro", "fin", "Nova movimentação") + `<div class="head"><button class="btn" data-act="m:fmv" data-n="-1" aria-label="Mês anterior">‹</button><b class="mid" style="text-transform:capitalize">${label}</b><button class="btn" data-act="m:fmv" data-n="1" aria-label="Próximo mês">›</button></div>
  <section class="card"><div class="stats">${sd("Recebido", o.recd, "okc")}${sd("A receber", o.torec)}${sd("Pago", o.dp, "bad")}${sd("A pagar", o.pend)}${sd("Saldo do mês", o.saldo)}${sd("Saldo acumulado", balance(FM))}</div><p class="mu" style="margin:0">Previsto no mês: ${money(o.rec - o.d)} (receitas ${money(o.rec)} − despesas ${money(o.d)}). Toque no quadrado de cada item para marcar como pago ou recebido.</p></section>
  <section class="card"><h3>Previsão dos próximos meses</h3>${[1, 2, 3].map(i => { const q = tot(shiftM(FM, i)); return `<div class="row" style="cursor:default"><div class="t"><b style="text-transform:capitalize">${new Date(+shiftM(FM, i).slice(0, 4), +shiftM(FM, i).slice(5) - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}</b><small>receitas ${money(q.rec)} · despesas ${money(q.d)} (só itens fixos e mensais já cadastrados)</small></div><b class="${q.rec - q.d < 0 ? "bad" : "okc"}">${money(q.rec - q.d)}</b></div>`; }).join("")}</section>
  <section class="card"><h3>Movimentações do mês</h3>${lines.join("") || empty("Nenhuma movimentação neste mês.")}</section>
  <div class="grid2"><section class="card"><h3>Últimos 6 meses</h3><div class="chart">${ms.map((mm, i) => `<div class="cc"><div class="cb"><i class="g" style="height:${T[i].rec / mx * 100}%"></i><i class="r" style="height:${T[i].d / mx * 100}%"></i></div><small>${mm.slice(5)}/${mm.slice(2, 4)}</small></div>`).join("")}</div><p class="mu">Verde: receitas previstas. Vermelho: despesas previstas.</p></section>
  <section class="card"><h3>Despesas por categoria</h3>${cl.map(([c, v]) => `<div style="margin-bottom:8px"><div class="row" style="border:0;padding:0;cursor:default"><div class="t"><b>${esc(c)}</b></div><small class="mu">${money(v)}</small></div>${bar(v / o.d * 100)}</div>`).join("") || empty("Sem despesas neste mês.")}</section></div>
  <section class="card"><div class="head" style="margin:0 0 6px"><h3 style="flex:1;margin:0">Metas de economia</h3><button class="btn" data-act="m:n" data-k="fgoals">Nova meta</button></div>${gl.join("") || empty("Defina quanto quer guardar e até quando.")}</section>`;
}

// ---------- Objetivos ----------
const prog = g => { const s = g.steps || []; return s.length ? s.filter(x => x.d).length / s.length * 100 : 0; };
function goals() {
  const a = L("goals").slice().sort((x, y) => PR[x.prio] - PR[y.prio] || (x.deadline || "9").localeCompare(y.deadline || "9"));
  return head("Objetivos", "goals", "Novo objetivo") + (a.map(g => { const p = prog(g), lt = D().tasks.filter(t => t.goalId === g.id); return `<section class="card"><div class="row" data-act="m:e" data-k="goals" data-id="${g.id}" style="border:0;padding-top:0"><div class="t"><b>${esc(g.title)}</b><small>${g.deadline ? "Prazo " + X.fmtD(g.deadline) : "Sem prazo"}${g.desc ? " · " + esc(g.desc) : ""}</small></div><span class="tag ${PR[g.prio] !== undefined ? g.prio : ""}">${esc(g.prio)}</span></div>${bar(p)}<p class="mu">${Math.round(p)}% concluído${lt.length ? " · tarefas: " + lt.filter(t => t.status === "done").length + "/" + lt.length : ""}</p>${(g.steps || []).map((s, i) => `<div class="row" data-act="m:st" data-id="${g.id}" data-i="${i}"><span class="ck${s.d ? " on" : ""}">${s.d ? X.ic("chk", 14) : ""}</span><div class="t"><b class="${s.d ? "dn" : ""}">${esc(s.t)}</b></div>${s.tk ? '<span class="tag">tarefa criada</span>' : ""}</div>`).join("")}${(g.steps || []).some(s => !s.d && !s.tk) ? `<div class="acts" style="justify-content:flex-start"><button class="btn" data-act="m:gt" data-id="${g.id}">Criar tarefas das etapas</button></div>` : ""}</section>`; }).join("") || empty("Crie um objetivo, divida em etapas e acompanhe o progresso."));
}

// ---------- Vida pessoal ----------
const YEARLY = ["Aniversário", "Data especial"];
const nextOcc = x => { if (!x.date) return null; if (!YEARLY.includes(x.kind)) return x.date; const t = T0(), y = +t.slice(0, 4); let d = y + x.date.slice(4); if (d < t) d = (y + 1) + x.date.slice(4); return d; };
const dd = d => Math.round((S.parse(d) - S.parse(T0())) / 864e5);
function life() {
  const a = L("life").filter(x => x.date).map(x => ({ x, n: nextOcc(x) })).sort((p, q) => { const pu = p.n >= T0(), qu = q.n >= T0(); return pu === qu ? (pu ? p.n.localeCompare(q.n) : q.n.localeCompare(p.n)) : pu ? -1 : 1; });
  return head("Vida pessoal", "life", "Novo registro") + `<section class="card">${a.map(({ x, n }) => { const k = dd(n), age = x.kind === "Aniversário" ? ` · ${+n.slice(0, 4) - +x.date.slice(0, 4)} anos` : ""; return row("life", x, esc(x.title), `${X.fmtD(n)} · ${esc(x.kind)}${age}${x.notes ? " · " + esc(x.notes) : ""}`, `<span class="tag ${k >= 0 && k <= 7 ? "Média" : ""}">${k === 0 ? "hoje" : k > 0 ? "em " + k + (k === 1 ? " dia" : " dias") : "passou"}</span>`); }).join("") || empty("Aniversários, datas especiais, viagens e planos ficam aqui.")}</section>`;
}

// ---------- Central de ideias ----------
function ideas() {
  const a = L("ideas").slice().reverse();
  return head("Ideias", "ideas", "Nova ideia") + `<section class="card"><label class="f"><span>Anote agora, organize depois</span><textarea id="iq" rows="3" placeholder="Escreva qualquer coisa..."></textarea></label><button class="btn pri" data-act="m:idea">Guardar ideia</button></section>
  <section class="card"><h3>Ideias guardadas</h3>${a.map(i => `<div class="idea">${row("ideas", i, esc(i.title).replace(/\n/g, "<br>"), `${X.fmtD(i.date || T0())}${i.to ? " · virou " + i.to : ""}`).replace("<b>", '<b class="w">')}<div class="acts" style="margin:0 0 8px;justify-content:flex-start"><button class="btn" data-act="m:conv" data-to="task" data-id="${i.id}">Tarefa</button><button class="btn" data-act="m:conv" data-to="event" data-id="${i.id}">Compromisso</button><button class="btn" data-act="m:conv" data-to="goal" data-id="${i.id}">Objetivo</button></div></div>`).join("") || empty("Nenhuma ideia ainda.")}</section>`;
}

export const views = { work, study, fin, goals, life, ideas };

// ---------- cartão do Dashboard (objetivos) e utilitários para o resumo inteligente ----------
export { money, hm, prog, nextOcc, dd, workSum };
export function dash() {
  const gs = L("goals").map(g => [g, prog(g)]).filter(([, p]) => p < 100).slice(0, 3);
  return `<section class="card"><h3>Objetivos em andamento</h3>${gs.map(([g, p]) => `<div class="gw" data-act="nav" data-tab="goals" style="cursor:pointer"><div class="row" style="border:0;padding:6px 0"><div class="t"><b>${esc(g.title)}</b></div><small class="mu">${Math.round(p)}%</small></div>${bar(p)}</div>`).join("") || empty("Nenhum objetivo em andamento.")}</section>`;
}

// ---------- ações (data-act="m:...") ----------
export function act(a, ds) {
  const it = ds.id && L(ds.k || "").find(x => x.id === ds.id);
  if ((a === "e" || a === "ck") && !it) { X.render(); return; } // item já não existe
  if (a === "n") edit(ds.k);
  else if (a === "e") edit(ds.k, it);
  else if (a === "ck") {
    if (ds.k === "study") it.status = it.status === "Concluído" ? "Pendente" : "Concluído";
    else if (it.rec === "monthly") { const pm = it.pm || (it.pm = []), i = pm.indexOf(FM); if (i >= 0) pm.splice(i, 1); else pm.push(FM); }
    else it.status = it.status === "Pago" ? "Pendente" : "Pago";
    S.save(); X.render();
  } else if (a === "st") { const g = L("goals").find(x => x.id === ds.id), s = g && g.steps[+ds.i]; if (!s) return; s.d = !s.d; S.save(); X.render(); }
  else if (a === "gt") {
    const g = L("goals").find(x => x.id === ds.id); if (!g) return; let n = 0;
    (g.steps || []).forEach(s => { if (!s.d && !s.tk) { D().tasks.push({ id: S.uid(), status: "todo", title: g.title + ": " + s.t, desc: "", cat: "Pessoal", prio: g.prio, date: g.deadline || "", time: "", rec: "none", goalId: g.id }); s.tk = true; n++; } });
    S.save(); X.render(); toast(n + (n === 1 ? " tarefa criada" : " tarefas criadas"));
  } else if (a === "fmv") { FM = shiftM(FM, +ds.n); X.render(); }
  else if (a === "idea") {
    const q = document.getElementById("iq"), v = (q.value || "").trim(); if (!v) { q.focus(); return; }
    L("ideas").push({ id: S.uid(), title: v, date: T0() }); S.save(); X.render();
  } else if (a === "conv") {
    const i = L("ideas").find(x => x.id === ds.id); if (!i) return; const mark = n => () => { i.to = n; S.save(); X.render(); };
    if (ds.to === "task") X.taskForm(null, { title: i.title }, mark("tarefa"));
    else if (ds.to === "event") X.eventForm(null, { title: i.title }, mark("compromisso"));
    else edit("goals", null, { title: i.title }, mark("objetivo"));
  } else if (a === "calc") {
    const g = id => document.getElementById(id).value, w = worked({ in: g("wi"), out: g("wo"), brk: g("wb") });
    document.getElementById("wres").textContent = "Jornada do dia: " + hm(w) + " · em 5 dias: " + hm(w * 5);
  } else if (a === "wmeta") {
    open(`<h2>Meta semanal</h2><label class="f"><span>Horas por semana</span><input type="number" id="wm" value="${weekHours()}"></label><div class="acts"><span class="sp"></span><button class="btn" data-x="no">Cancelar</button><button class="btn pri" data-x="ok">Salvar</button></div>`, () => {
      const v = num(document.getElementById("wm").value); if (v <= 0) return false;
      (D().settings = D().settings || {}).weekHours = v; S.save(); X.render();
    });
  } else if (a === "exp") { B.exportFile().then(() => X.render());
  } else if (a === "leg") {
    open(`<h2>Folgas do app antigo</h2><p class="mu">Substitui a escala de folgas atual pela salva neste navegador pelo app antigo.</p><div class="acts"><span class="sp"></span><button class="btn" data-x="no">Cancelar</button><button class="btn pri" data-x="ok">Importar</button></div>`, () => { toast(S.importLegacy() ? "Folgas importadas." : "Nada encontrado do app antigo."); X.render(); });
  } else if (a === "imp") { B.importFlow(!!X.api, () => X.render());
  }
}

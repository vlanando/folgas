// LIFE CONTROL: navegação, Dashboard, Agenda, Tarefas e Folgas (módulo preservado do app antigo).
import * as S from "./store.js";
import { esc, form, open, toast } from "./ui.js";
import * as M from "./modules.js";
import * as I from "./insights.js";
import { CONFIG } from "./config.js";
import { createApi } from "./supa.js";
import { createSync } from "./sync.js";
import * as Auth from "./auth-ui.js";
import * as N from "./notify.js";
import * as A from "./attach.js";
import * as AI from "./ai.js";
import * as B from "./backup.js";
import * as Fo from "./folgas.js";

const $ = q => document.querySelector(q);
const MES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const n0 = new Date();
const st = { tab: "home", mode: "month", date: S.today(), tf: "hoje", fy: n0.getFullYear(), fm: n0.getMonth() };

const ICON = {
  home: "M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  cal: "M7 3v3M17 3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z",
  chk: "M4 12l5 5L20 6",
  ppl: "M16 8a3 3 0 1 0-6 0 3 3 0 0 0 6 0zM5 20c0-3.5 3-6 7-6s7 2.5 7 6",
  plus: "M12 5v14M5 12h14",
  work: "M3 8h18v12H3zM9 8V5h6v3M3 13h18",
  book: "M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM8 7h7",
  wallet: "M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H3zM3 7l12-3v3M17 14h2",
  target: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  heart: "M12 20s-7-4.5-9-9a4.5 4.5 0 0 1 9-2 4.5 4.5 0 0 1 9 2c-2 4.5-9 9-9 9z",
  bulb: "M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10c1 1 1 2 1 3h6c0-1 0-2 1-3a6 6 0 0 0-4-10z",
  more: "M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z",
  spark: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z",
  bell: "M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15zM10 21a2 2 0 0 0 4 0",
};
const ic = (n, s = 22) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${ICON[n]}"/></svg>`;
const TABS = [["home", "Início", "home"], ["agenda", "Agenda", "cal"], ["tasks", "Tarefas", "chk"], ["work", "Trabalho", "work"], ["study", "Estudos", "book"], ["fin", "Financeiro", "wallet"], ["goals", "Objetivos", "target"], ["life", "Vida pessoal", "heart"], ["ideas", "Ideias", "bulb"], ["folgas", "Folgas", "ppl"], ["ai", "LIFE AI", "spark"], ["notif", "Notificações", "bell"]];
const BOT = ["home", "agenda", "tasks", "ai"]; // barra inferior do celular; o resto fica em "Mais"

const fmtD = s => { const d = S.parse(s); return DIAS[d.getDay()] + ", " + d.getDate() + " de " + MES[d.getMonth()].toLowerCase(); };
const fmtS = s => { const d = S.parse(s); return d.getDate() + " " + MES[d.getMonth()].slice(0, 3).toLowerCase(); };
const pl = (n, a, b) => n + " " + (n === 1 ? a : b);
const pc = p => ["Alta", "Média", "Baixa"].includes(p) ? p : ""; // só valores conhecidos viram classe CSS
const rank = { Alta: 0, "Média": 1, Baixa: 2 };

// ---------- linhas reutilizáveis ----------
const trow = t => `<div class="row" data-act="et" data-id="${t.id}"><button class="ck${t.status === "done" ? " on" : ""}" data-act="tg" data-id="${t.id}" aria-label="Concluir">${t.status === "done" ? ic("chk", 14) : ""}</button><div class="t"><b class="${t.status === "done" ? "dn" : ""}">${esc(t.title)}</b><small>${esc([t.date ? fmtD(t.date) : "Sem data", t.time, t.cat].filter(Boolean).join(" · "))}</small></div><span class="tag ${pc(t.prio)}">${esc(t.prio)}</span></div>`;
const erow = (e, d, c) => `<div class="row" data-act="ee" data-id="${e.id}"><div class="tm">${esc(e.time || "•")}</div><div class="t"><b>${esc(e.title)}</b><small>${esc([d ? fmtD(d) : "", e.time ? e.time + (e.end ? "–" + e.end : "") : "Dia todo", e.cat, e.rec && e.rec !== "none" ? "repete" : ""].filter(Boolean).join(" · "))}</small></div>${c ? '<span class="tag Alta">conflito</span>' : ""}</div>`;
function dayItems(d) {
  const cf = new Set(S.conflicts(d).flat().map(e => e.id));
  const tk = S.get().tasks.filter(x => x.date === d).sort((a, b) => (a.time || "").localeCompare(b.time || ""));
  return S.eventsOn(d).map(e => erow(e, null, cf.has(e.id))).join("") + tk.map(trow).join("");
}
function upcoming(n = 14) {
  const out = [], t = S.today(), hm = new Date().toTimeString().slice(0, 5);
  for (let i = 0; i < n; i++) { const d = S.add(t, i); for (const e of S.eventsOn(d)) if (!(i === 0 && e.time && e.time < hm)) out.push([d, e]); }
  return out;
}

// ---------- Dashboard ----------
function home() {
  const db = S.get(), t = S.today(), hr = new Date().getHours();
  const g = hr < 12 ? "Bom dia" : hr < 18 ? "Boa tarde" : "Boa noite";
  const todo = db.tasks.filter(x => x.status !== "done");
  const late = todo.filter(x => x.date && x.date < t), tod = todo.filter(x => x.date === t);
  const cf = S.conflicts(t), up = upcoming().slice(0, 5);
  const pri = todo.filter(x => !(x.date && x.date < t) && (x.prio === "Alta" || x.date === t)).sort((a, b) => rank[a.prio] - rank[b.prio]).slice(0, 5);
  const ws = S.weekStart(t), we = S.add(ws, 6);
  const done = db.log.filter(d => d >= ws && d <= we).length, pend = todo.filter(x => x.date >= ws && x.date <= we).length;
  const pct = done + pend ? Math.round(done / (done + pend) * 100) : 0;
  const nf = Object.keys(db.folgas.days).filter(k => k >= t && db.folgas.days[k].f.length).sort().slice(0, 4);
  return `<section class="card hero"><h1>${g}</h1><div class="mu">${fmtD(t)}</div><div class="clock" id="clock">${new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</div>
  <p>Hoje: ${pl(S.eventsOn(t).length, "compromisso", "compromissos")} e ${pl(tod.length, "tarefa", "tarefas")}.${late.length ? ` <span class="bad">${pl(late.length, "atrasada", "atrasadas")}.</span>` : ""}${cf.length ? ' <span class="bad">Há conflito de horário hoje.</span>' : ""}</p></section>
  ${I.alerts()}${I.tiles()}
  <div class="grid2">
  <section class="card"><h3>Próximos compromissos</h3>${up.map(([d, e]) => erow(e, d)).join("") || '<p class="mu">Nenhum compromisso nos próximos 14 dias.</p>'}</section>
  <section class="card"><h3>Tarefas prioritárias</h3>${pri.map(trow).join("") || '<p class="mu">Nada urgente por enquanto.</p>'}</section>
  <section class="card"><h3>Atrasadas</h3>${late.slice(0, 5).map(trow).join("") || '<p class="mu">Nenhuma tarefa atrasada.</p>'}</section>
  <section class="card"><h3>Próximas folgas</h3>${nf.map(k => `<div class="row" data-act="nav" data-tab="folgas"><div class="tm">${k.slice(8)}/${k.slice(5, 7)}</div><div class="t"><b>${db.folgas.days[k].f.map(esc).join(" e ")}</b></div></div>`).join("") || '<p class="mu">Nenhuma folga marcada.</p>'}</section>
  </div>
  ${M.dash()}<section class="card"><h3>Progresso da semana</h3><div class="bar"><i style="width:${pct}%"></i></div><p class="mu">${done} concluídas e ${pend} pendentes nesta semana (${pct}%).</p></section>`;
}

// ---------- Agenda ----------
function monthGrid(dt) {
  const y = dt.getFullYear(), m = dt.getMonth(), off = (new Date(y, m, 1).getDay() + 6) % 7, n = new Date(y, m + 1, 0).getDate(), t = S.today();
  let h = '<div class="mg">' + ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"].map(x => `<div class="dw">${x}</div>`).join("");
  for (let i = 0; i < off; i++) h += '<div class="cell em"></div>';
  for (let i = 1; i <= n; i++) {
    const k = S.iso(new Date(y, m, i)), ev = S.eventsOn(k), tk = S.get().tasks.filter(x => x.date === k && x.status !== "done");
    h += `<button class="cell${k === t ? " td" : ""}" data-act="day" data-d="${k}"><span class="n">${i}</span><span class="dots">${ev.slice(0, 4).map(() => "<i></i>").join("")}${tk.slice(0, 4).map(() => '<i class="t"></i>').join("")}</span></button>`;
  }
  return h + "</div>";
}
function agenda() {
  const d = st.date, dt = S.parse(d); let label, body;
  if (st.mode === "month") { label = MES[dt.getMonth()] + " " + dt.getFullYear(); body = monthGrid(dt) + '<p class="mu">Azul: compromissos. Verde: tarefas. Toque num dia para abrir.</p>'; }
  else if (st.mode === "week") {
    const ws = S.weekStart(d); label = fmtS(ws) + " – " + fmtS(S.add(ws, 6));
    body = '<div class="wk">' + [...Array(7)].map((_, i) => { const x = S.add(ws, i); return `<div class="card${x === S.today() ? " td" : ""}"><h3 data-act="day" data-d="${x}" style="cursor:pointer">${fmtD(x)}</h3>${dayItems(x) || '<small class="mu">Livre</small>'}</div>`; }).join("") + "</div>";
  } else {
    label = fmtD(d); const cf = S.conflicts(d);
    body = `<div class="card">${cf.length ? `<p class="bad">Conflito de horário: ${cf.map(c => esc(c[0].title) + " e " + esc(c[1].title)).join("; ")}</p>` : ""}${dayItems(d) || '<p class="mu">Nada marcado para este dia.</p>'}</div>`;
  }
  const seg = [["month", "Mês"], ["week", "Semana"], ["day", "Dia"]].map(([k, l]) => `<button class="chip${st.mode === k ? " on" : ""}" data-act="mode" data-m="${k}">${l}</button>`).join("");
  return `<div class="head"><h2>Agenda</h2><button class="btn pri" data-act="ne">Novo compromisso</button></div><div class="chips">${seg}</div>
  <div class="head"><button class="btn" data-act="prev" aria-label="Anterior">‹</button><b class="mid">${label}</b><button class="btn" data-act="next" aria-label="Próximo">›</button><button class="btn" data-act="now">Hoje</button></div>${body}`;
}
function shift(n) {
  const d = S.parse(st.date);
  if (st.mode === "month") { d.setDate(1); d.setMonth(d.getMonth() + n); } else d.setDate(d.getDate() + (st.mode === "week" ? 7 : 1) * n);
  st.date = S.iso(d);
}

// ---------- Tarefas ----------
const FILTERS = [["hoje", "Hoje"], ["amanha", "Amanhã"], ["semana", "Esta semana"], ["prox", "Próximas"], ["atr", "Atrasadas"], ["ok", "Concluídas"]];
function tfilter(k) {
  const t = S.today(), all = S.get().tasks, td = all.filter(x => x.status !== "done");
  const r = { hoje: td.filter(x => x.date === t), amanha: td.filter(x => x.date === S.add(t, 1)), semana: td.filter(x => x.date >= t && x.date <= S.add(t, 6)), prox: td.filter(x => !x.date || x.date > t), atr: td.filter(x => x.date && x.date < t), ok: all.filter(x => x.status === "done") };
  return r[k].sort((a, b) => (a.date || "9").localeCompare(b.date || "9") || (a.time || "").localeCompare(b.time || "") || rank[a.prio] - rank[b.prio]);
}
function tasks() {
  const chips = FILTERS.map(([k, l]) => `<button class="chip${st.tf === k ? " on" : ""}" data-act="tf" data-k="${k}">${l} <span class="cnt">${tfilter(k).length}</span></button>`).join("");
  const l = tfilter(st.tf);
  return `<div class="head"><h2>Tarefas</h2><button class="btn pri" data-act="nt">Nova tarefa</button></div><div class="chips">${chips}</div><section class="card">${l.map(trow).join("") || '<p class="mu">Nenhuma tarefa nesta lista.</p>'}</section>`;
}
const LEAD = [["", "Padrão"], ["0", "No horário"], ["10", "10 min antes"], ["30", "30 min antes"], ["60", "1 hora antes"], ["1440", "1 dia antes"]];
const taskExtra = () => [{ name: "goalId", label: "Objetivo relacionado", type: "select", options: [["", "Nenhum"], ...S.get().goals.map(g => [g.id, g.title])] }, { name: "lead", label: "Lembrete", type: "select", options: LEAD }];
const TF = [{ name: "title", label: "Título" }, { name: "desc", label: "Descrição", type: "textarea" }, { name: "cat", label: "Categoria", type: "select", options: S.CATS }, { name: "prio", label: "Prioridade", type: "select", options: S.PRIO }, { name: "date", label: "Data", type: "date" }, { name: "time", label: "Horário", type: "time" }, { name: "rec", label: "Repetição", type: "select", options: S.REC }];
const EF = [{ name: "title", label: "Título" }, { name: "desc", label: "Descrição", type: "textarea" }, { name: "cat", label: "Categoria", type: "select", options: S.CATS }, { name: "date", label: "Data", type: "date", req: 1 }, { name: "time", label: "Início", type: "time" }, { name: "end", label: "Fim", type: "time" }, { name: "rec", label: "Repetição", type: "select", options: S.REC }];
function taskForm(t, pre, cb) {
  if (t) setTimeout(() => A.mount("tasks", t.id), 0);
  form({
    title: t ? "Editar tarefa" : "Nova tarefa", fields: TF.concat(taskExtra()),
    values: t || { cat: "Pessoal", prio: "Média", rec: "none", date: st.tf === "amanha" ? S.add(S.today(), 1) : S.today(), ...pre },
    onSave: v => { if (t) Object.assign(t, v); else S.get().tasks.push({ id: S.uid(), status: "todo", ...v }); S.save(); render(); if (cb) cb(); },
    onDelete: t && (() => { const db = S.get(); db.tasks = db.tasks.filter(x => x !== t); S.save(); A.purge("tasks", t.id); render(); }),
  });
}
function eventForm(e, pre, cb) {
  if (e) setTimeout(() => A.mount("events", e.id), 0);
  form({
    title: e ? "Editar compromisso" : "Novo compromisso", fields: EF.concat([{ name: "lead", label: "Lembrete", type: "select", options: LEAD }]),
    values: e || { cat: "Pessoal", rec: "none", date: st.tab === "agenda" ? st.date : S.today(), ...pre },
    onSave: v => {
      const ev = e || { id: S.uid() }; Object.assign(ev, v); if (!e) S.get().events.push(ev);
      S.save(); render(); if (cb) cb();
      const c = S.conflicts(v.date).find(p => p.includes(ev));
      if (c) toast("Conflito de horário com " + (c[0] === ev ? c[1] : c[0]).title);
    },
    onDelete: e && (() => { const db = S.get(); db.events = db.events.filter(x => x !== e); S.save(); A.purge("events", e.id); render(); }),
  });
}

// ---------- Folgas (módulo do app antigo, com os mesmos dados) ----------
function folgas() {
  const F = S.get().folgas, y = st.fy, m = st.fm, off = (new Date(y, m, 1).getDay() + 6) % 7, n = new Date(y, m + 1, 0).getDate(), p = y + "-" + S.pad(m + 1) + "-";
  let h = '<div class="mg">' + ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"].map(x => `<div class="dw">${x}</div>`).join("");
  for (let i = 0; i < off; i++) h += '<div class="cell em"></div>';
  for (let i = 1; i <= n; i++) {
    const k = p + S.pad(i), v = F.days[k] || { f: [], c: false, t: "" };
    h += `<button class="cell${k === S.today() ? " td" : ""}" data-act="fd" data-k="${k}"><span class="n">${i}</span>${v.f.map(x => `<span class="pl">${esc(x)}</span>`).join("")}${v.c ? '<span class="pl cl">Fechado</span>' : ""}</button>`;
  }
  const board = F.people.map(x => { const ds = Object.keys(F.days).filter(k => k.startsWith(p) && F.days[k].t === x).sort(); return `<div><b>${esc(x)}</b><div class="dates">${ds.map(k => `<span>${k.slice(8)}/${k.slice(5, 7)}</span>`).join("") || '<small class="mu">Sem datas</small>'}</div></div>`; }).join("");
  return `<div class="head"><h2>Folgas</h2></div><div class="head"><button class="btn" data-act="fmv" data-n="-1" aria-label="Mês anterior">‹</button><b class="mid">${MES[m]} ${y}</b><button class="btn" data-act="fmv" data-n="1" aria-label="Próximo mês">›</button></div>${h}</div>
  <section class="card" style="margin-top:14px"><h3>${esc(F.task)}</h3><div class="grid3">${board}</div></section>
  <section class="card"><h3>Resumo do mês e sugestão</h3><div class="pills">${F.people.map(x => `<span class="pill">${esc(x)}: ${Object.keys(F.days).filter(k => k.startsWith(p) && F.days[k].f.includes(x)).length} folgas</span>`).join("")}</div><div class="acts" style="justify-content:flex-start"><button class="btn" data-act="fsg">Sugerir folgas do mês</button></div></section>
  <section class="card"><h3>Pessoas</h3><div class="pills">${F.people.map((x, i) => `<span class="pill">${esc(x)}<button data-act="fpd" data-i="${i}" aria-label="Remover ${esc(x)}">×</button></span>`).join("")}</div><div class="acts" style="justify-content:flex-start"><button class="btn" data-act="fpa">Adicionar pessoa</button><button class="btn" data-act="fpt">Renomear tarefa</button></div></section>`;
}
function sugDlg() {
  open(`<h2>Sugerir folgas de ${MES[st.fm]}</h2><label class="f"><span>Folgas por dia (segunda a sábado)</span><select id="fs1"><option>1</option><option>2</option></select></label><label class="f"><span>Folgas aos domingos</span><select id="fs2"><option>1</option><option>2</option></select></label><p class="mu">Só preenche dias sem folga marcada e que não estejam fechados, equilibrando entre as pessoas. Você confirma antes de aplicar.</p><div class="acts"><span class="sp"></span><button class="btn" data-x="no">Cancelar</button><button class="btn pri" data-x="ok">Ver sugestão</button></div>`, () => {
    const F = S.get().folgas, r = Fo.suggest(F, st.fy, st.fm, +document.getElementById("fs1").value, +document.getElementById("fs2").value), n = Object.keys(r.days).length;
    open(`<h2>Sugestão</h2><p>${n} dias serão preenchidos:</p><div class="pills">${Object.entries(r.per).map(([k, v]) => `<span class="pill">${esc(k)}: +${v}</span>`).join("")}</div><div class="acts"><span class="sp"></span><button class="btn" data-x="no">Cancelar</button><button class="btn pri" data-x="ok">Aplicar</button></div>`, () => { Object.entries(r.days).forEach(([k, f]) => { F.days[k] = { f, c: false, t: "" }; }); S.save(); render(); });
    return false;
  });
}
function nameDlg(title, val, apply) {
  open(`<h2>${esc(title)}</h2><label class="f"><input type="text" id="nm" value="${esc(val)}"></label><div class="acts"><span class="sp"></span><button class="btn" data-x="no">Cancelar</button><button class="btn pri" data-x="ok">Salvar</button></div>`, () => { apply(document.getElementById("nm").value.trim()); S.save(); render(); });
}
function folgaDlg(k) {
  const F = S.get().folgas, v = F.days[k] || { f: [], c: false, t: "" };
  open(`<h2>${fmtD(k)}</h2><div class="f"><span>Folga</span>${F.people.map(p => `<label class="ckb"><input type="checkbox" name="p" value="${esc(p)}"${v.f.includes(p) ? " checked" : ""}> ${esc(p)}</label>`).join("")}</div><label class="ckb"><input type="checkbox" name="c"${v.c ? " checked" : ""}> Dia fechado</label><label class="f"><span>${esc(F.task)}</span><select name="t"><option value="">Ninguém</option>${F.people.map(p => `<option${v.t === p ? " selected" : ""}>${esc(p)}</option>`).join("")}</select></label><div class="acts"><span class="sp"></span><button class="btn" data-x="no">Cancelar</button><button class="btn pri" data-x="ok">Salvar</button></div>`, d => {
    const nv = { f: [...d.querySelectorAll("input[name=p]")].filter(i => i.checked).map(i => i.value), c: d.querySelector("input[name=c]").checked, t: d.querySelector("select[name=t]").value };
    if (!nv.f.length && !nv.c && !nv.t) delete F.days[k]; else F.days[k] = nv;
    S.save(); render();
  });
}

// ---------- navegação e eventos ----------
const navBtn = (k, l, i, on) => `<button class="nb${on ? " on" : ""}" data-act="nav" data-tab="${k}">${ic(i)}<span>${l}</span></button>`;
const SYNC = { ok: ["Sincronizado", "ok"], syncing: ["Sincronizando...", ""], offline: ["Offline", "warn"], error: ["Erro de sincronização", "bad"], auth: ["Entre novamente", "bad"], local: ["Modo local (sem nuvem)", "warn"], idle: ["", ""] };
let syncState = ["local", ""];
function setStatus(s, m) {
  syncState = [s, m]; const el = $("#sync"); if (!el) return;
  const pend = sync ? sync.pending() : 0, [t, c] = SYNC[s] || SYNC.idle;
  el.textContent = t + (s === "offline" && pend ? " · " + pend + " pendente(s)" : ""); el.className = "sync " + c; el.title = m || "";
  if (s === "auth" && api && !document.body.classList.contains("gated")) Auth.gate({ api, redirect: location.origin + location.pathname, onAuth: () => { sync.run(); render(); } });
}
function more() {
  const cf = S.get().conflicts, u = api && api.user();
  return `<div class="head"><h2>Mais</h2></div><div class="mgrid">${TABS.filter(t => !BOT.includes(t[0])).map(([k, l, i]) => `<button class="mtile" data-act="nav" data-tab="${k}">${ic(i, 26)}<span>${l}</span></button>`).join("")}</div>
  <section class="card" style="margin-top:14px"><h3>Conta e sincronização</h3>${api ? `<p>${u ? "Conectado como <b>" + esc(u.email) + "</b>" : "Sem sessão."}</p><p class="mu">Estado: ${esc(SYNC[syncState[0]] ? SYNC[syncState[0]][0] : "")}${sync && sync.pending() ? " · " + sync.pending() + " alteração(ões) pendente(s)" : ""}</p><div class="acts" style="justify-content:flex-start;flex-wrap:wrap"><button class="btn" data-act="sy">Sincronizar agora</button><button class="btn danger" data-act="lo">Sair</button></div>` : '<p class="mu">Modo local: os dados ficam só neste aparelho e não sincronizam. Para sincronizar entre iPhone e computador, configure o Supabase (CONFIGURACAO.md).</p>'}</section>
  ${cf.length ? `<section class="card"><h3>Conflitos de edição (${cf.length})</h3><p class="mu">Duas edições do mesmo registro. Valeu a mais recente; a outra está guardada aqui.</p>${cf.map(c => `<div class="row" style="cursor:default"><div class="t"><b>${esc(c.title)}</b><small>${esc(c.kind)} · ${new Date(c.at).toLocaleString("pt-BR")}</small></div><button class="btn" data-act="cf:r" data-id="${esc(c.id)}">Restaurar</button><button class="btn" data-act="cf:d" data-id="${esc(c.id)}">Descartar</button></div>`).join("")}</section>` : ""}
  <section class="card"><h3>Backup e dados</h3><p class="mu">${api ? "Seus dados estão na nuvem e neste aparelho." : "Os dados ficam salvos neste aparelho."} O backup é um arquivo com verificação de integridade${S.get().lastBackup ? " (último: " + esc(S.get().lastBackup) + ")" : ""}.</p><div class="acts" style="justify-content:flex-start;flex-wrap:wrap"><button class="btn" data-act="m:exp">Baixar backup</button><button class="btn" data-act="m:imp">Restaurar backup</button>${S.legacyAvailable() ? '<button class="btn" data-act="m:leg">Importar folgas do app antigo</button>' : ""}</div></section>`;
}
function cfAct(a, id) {
  const db = S.get(), c = db.conflicts.find(x => x.id === id); if (!c) return;
  if (a === "r") { if (c.kind.startsWith("meta:")) db[c.kind.slice(5)] = c.data.v; else { const arr = db[c.kind], i = arr.findIndex(x => x.id === c.data.id); if (i >= 0) arr[i] = { ...c.data }; else arr.push({ ...c.data }); } toast("Versão restaurada."); }
  db.conflicts = db.conflicts.filter(x => x !== c); S.save(); render();
}
function render() {
  $("#nav").innerHTML = TABS.map(([k, l, i]) => navBtn(k, l, i, st.tab === k)).join("");
  $("#bnav").innerHTML = TABS.filter(t => BOT.includes(t[0])).map(([k, l, i]) => navBtn(k, l, i, st.tab === k)).join("") + navBtn("more", "Mais", "more", !BOT.includes(st.tab));
  $("#fabi").innerHTML = ic("plus", 26);
  $("#main").innerHTML = ({ home, agenda, tasks, folgas, more, ai: AI.view, notif: N.view, ...M.views })[st.tab]();
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-act]");
  if (!b) { $("#fm").classList.remove("open"); return; }
  const a = b.dataset.act, db = S.get();
  if (a !== "fab") $("#fm").classList.remove("open");
  if (a === "fab") $("#fm").classList.toggle("open");
  else if (a === "nav") { st.tab = b.dataset.tab; render(); }
  else if (a === "nt") taskForm();
  else if (a === "ne") eventForm();
  else if (a === "et") { const x = db.tasks.find(i => i.id === b.dataset.id); if (x) taskForm(x); else render(); }
  else if (a === "ee") { const x = db.events.find(i => i.id === b.dataset.id); if (x) eventForm(x); else render(); }
  else if (a === "tg") { S.toggleTask(db.tasks.find(x => x.id === b.dataset.id)); render(); }
  else if (a === "mode") { st.mode = b.dataset.m; render(); }
  else if (a === "prev" || a === "next") { shift(a === "next" ? 1 : -1); render(); }
  else if (a === "now") { st.date = S.today(); render(); }
  else if (a === "day") { st.date = b.dataset.d; st.mode = "day"; st.tab = "agenda"; render(); }
  else if (a === "tf") { st.tf = b.dataset.k; render(); }
  else if (a === "fmv") { st.fm += +b.dataset.n; if (st.fm < 0) { st.fm = 11; st.fy--; } if (st.fm > 11) { st.fm = 0; st.fy++; } render(); }
  else if (a === "fd") folgaDlg(b.dataset.k);
  else if (a === "fsg") sugDlg();
  else if (a === "fpa") nameDlg("Nova pessoa", "", v => { const F = db.folgas; if (v && !F.people.includes(v)) F.people.push(v); });
  else if (a === "fpt") nameDlg("Nome da tarefa", db.folgas.task, v => { if (v) db.folgas.task = v; });
  else if (a === "fpd") { const F = db.folgas, p = F.people[+b.dataset.i]; if (p !== undefined) open(`<h2>Remover ${esc(p)}?</h2><p class="mu">As folgas e tarefas marcadas para essa pessoa também serão removidas.</p><div class="acts"><span class="sp"></span><button class="btn" data-x="no">Cancelar</button><button class="btn danger" data-x="ok">Remover</button></div>`, () => { F.people.splice(+b.dataset.i, 1); Object.keys(F.days).forEach(k => { const d = F.days[k]; d.f = d.f.filter(x => x !== p); if (d.t === p) d.t = ""; if (!d.f.length && !d.c && !d.t) delete F.days[k]; }); S.save(); render(); }); }
  else if (a.startsWith("m:")) M.act(a.slice(2), b.dataset);
  else if (a.startsWith("n:")) N.act(a.slice(2), b.dataset);
  else if (a.startsWith("a:")) AI.act(a.slice(2), b.dataset);
  else if (a.startsWith("cf:")) cfAct(a.slice(3), b.dataset.id);
  else if (a === "sy") { if (sync) sync.run(); }
  else if (a === "lo") logout();
});
// ---------- nuvem (Supabase), login e sincronização ----------
const cloud = !!(CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY);
const api = cloud ? createApi({ url: CONFIG.SUPABASE_URL.replace(/\/$/, ""), key: CONFIG.SUPABASE_ANON_KEY }) : null;
let sync = null;
const ctx = { render, taskForm, eventForm, trow, erow, fmtD, ic, upcoming, api };
[M, N, A, AI].forEach(m => m.init(ctx));
window.LC = { st, render };
setInterval(() => { const c = $("#clock"); if (c) c.textContent = new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }); }, 15000);
document.addEventListener("change", e => { N.onChange(e); });
$("#sync").onclick = () => { if (sync) sync.run(); };
function go(tab) { if (TABS.some(t => t[0] === tab) || tab === "more") { st.tab = tab; render(); } }

// Dados antigos deste aparelho (modo local) podem ser enviados para a conta na primeira entrada.
function maybeMigrate() {
  return new Promise(res => {
    const uid = api.user().id, flag = "lifecontrol-migrated-" + uid, loc = S.store.localData();
    if (localStorage.getItem(flag) || S.store.hasData() || !loc || !S.store.hasData("lifecontrol-v1")) { localStorage.setItem(flag, "1"); return res(); }
    const n = ["tasks", "events", "work", "study", "fin", "fgoals", "goals", "life", "ideas"].reduce((t, k) => t + (loc[k] || []).length, 0), d = $("#dlg");
    d.oncancel = e => e.preventDefault(); // precisa escolher
    d.addEventListener("close", () => { d.oncancel = null; localStorage.setItem(flag, "1"); res(); }, { once: true });
    open(`<h2>Enviar dados deste aparelho?</h2><p>Encontramos ${n} registros salvos neste aparelho (de antes de criar a conta). Quer enviá-los para a sua conta?</p><p class="mu">Uma cópia continua guardada aqui. Nada é apagado.</p><div class="acts"><span class="sp"></span><button class="btn" data-x="no">Começar vazio</button><button class="btn pri" data-x="ok">Enviar para a conta</button></div>`, () => { S.store.adopt(loc); });
  });
}
async function start() {
  S.store.use(api.user().id); await maybeMigrate();
  sync = createSync({ store: S.store, api, onStatus: setStatus }); sync.start(); render();
  N.check(); setInterval(() => { try { N.check(); } catch (e) {} }, 30000);
}
function logout() {
  const go2 = async () => { await N.unsubscribePush(); const id = api.user() && api.user().id; await api.signOut(); if (id) S.store.dropUser(id); location.reload(); };
  const p = sync ? sync.pending() : 0;
  if (!p) return go2();
  open(`<h2>Sair da conta?</h2><p class="bad">Há ${p} alteração(ões) ainda não sincronizada(s). Se sair agora, elas serão perdidas neste aparelho.</p><div class="acts"><span class="sp"></span><button class="btn" data-x="no">Cancelar</button><button class="btn danger" data-x="ok">Sair mesmo assim</button></div>`, () => { go2(); });
}
(async function boot() {
  if (!api) { // modo local: funciona como antes, sem login
    setStatus("local"); render(); N.check(); setInterval(() => { try { N.check(); } catch (e) {} }, 30000);
    const d0 = S.get();
    if (!d0.seeded) fetch("dados.json").then(r => r.ok ? r.json() : null).then(d => { const db = S.get(); db.seeded = true; if (d && d.days && !Object.keys(db.folgas.days).length) db.folgas = d; S.save(); render(); }).catch(() => {});
    return go((location.hash || "").slice(1));
  }
  const hi = api.parseHash(location.hash || ""), redirect = location.origin + location.pathname;
  if (hi && hi.type !== "recovery") { try { await api.adopt(hi); history.replaceState(null, "", location.pathname); } catch (e) {} }
  if (api.session() && !(hi && hi.type === "recovery")) { await start(); go((location.hash || "").slice(1)); }
  else Auth.gate({ api, hashInfo: hi && hi.type === "recovery" ? hi : null, redirect, onAuth: start });
})();

if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); // pede ao navegador para não apagar os dados
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("sw.js").then(r => r.addEventListener("updatefound", () => {
    const w = r.installing;
    if (w) w.addEventListener("statechange", () => { if (w.state === "installed" && navigator.serviceWorker.controller) toast("Nova versão instalada. Feche e abra o app para atualizar."); });
  })).catch(() => {});
  navigator.serviceWorker.addEventListener("message", e => { if (e.data && e.data.tab) go(e.data.tab); }); // toque numa notificação
}

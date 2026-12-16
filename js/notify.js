// Notificações: permissão, push em segundo plano (via servidor), lembretes com o app aberto,
// central (concluir/adiar) e histórico. Só promete o que a plataforma realmente oferece.
import * as S from "./store.js";
import { CONFIG } from "./config.js";
import { dueReminders, mergePrefs, localNow, addDays } from "./reminders-core.js";
import { esc, toast } from "./ui.js";

let X = {}; export const init = c => { X = c; };
const N = () => { const n = S.get().notif; n.hist = n.hist || []; n.done = n.done || {}; n.snooze = n.snooze || {}; return n; };
export const prefs = () => mergePrefs(S.get().notif.prefs);
const LEADS = [[0, "No horário"], [10, "10 min antes"], [30, "30 min antes"], [60, "1 hora antes"], [120, "2 horas antes"], [1440, "1 dia antes"], [4320, "3 dias antes"], [10080, "7 dias antes"]];
const CATS = [["events", "Compromissos e trabalho"], ["tasks", "Tarefas"], ["study", "Provas e trabalhos escolares"], ["bills", "Contas a pagar"], ["goals", "Metas e objetivos"], ["life", "Aniversários e datas especiais"]];

export function support() {
  const w = typeof window !== "undefined" ? window : {}, nv = typeof navigator !== "undefined" ? navigator : {};
  const standalone = !!(nv.standalone || (w.matchMedia && w.matchMedia("(display-mode: standalone)").matches));
  const ios = /iphone|ipad|ipod/i.test(nv.userAgent || "") || (nv.platform === "MacIntel" && nv.maxTouchPoints > 1);
  return { notif: "Notification" in w, push: "PushManager" in w && "serviceWorker" in nv, standalone, ios, perm: "Notification" in w ? Notification.permission : "unsupported" };
}
export function statusText() {
  const s = support(), cloud = !!X.api;
  if (!s.notif) return ["warn", "Este navegador não oferece notificações."];
  if (s.ios && !s.standalone) return ["warn", "No iPhone, o iOS só permite notificações para apps instalados: toque em Compartilhar > Adicionar à Tela de Início e abra pelo ícone."];
  if (s.perm === "denied") return ["bad", "Notificações bloqueadas. Libere em Ajustes do iPhone > Notificações > LIFE CONTROL (ou nas configurações do navegador)."];
  if (s.perm !== "granted") return ["warn", "Notificações desativadas. Toque em Ativar para pedir permissão."];
  if (!cloud) return ["warn", "Permissão concedida. Sem conta na nuvem, os avisos só aparecem com o app aberto."];
  if (!CONFIG.VAPID_PUBLIC_KEY || !s.push) return ["warn", "Permissão concedida. Para receber com o app fechado falta configurar o push (veja CONFIGURACAO.md)."];
  return ["ok", "Permissão concedida. Avisos em segundo plano dependem de o push estar ativo abaixo."];
}
const b64 = s => { const p = "=".repeat((4 - s.length % 4) % 4), r = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(r, c => c.charCodeAt(0)); };
export async function subscribePush() {
  if (!X.api || !CONFIG.VAPID_PUBLIC_KEY || !support().push) throw new Error("Push não está configurado.");
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(CONFIG.VAPID_PUBLIC_KEY) });
  const j = sub.toJSON();
  await X.api.savePush({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, tz: prefs().tz, ua: String(navigator.userAgent).slice(0, 200) });
  return true;
}
export async function unsubscribePush() {
  try { const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription(); if (sub) { try { await X.api.deletePush(sub.endpoint); } catch (e) {} await sub.unsubscribe(); } } catch (e) {}
}
export async function pushActive() { try { const reg = await navigator.serviceWorker.ready; return !!(await reg.pushManager.getSubscription()); } catch (e) { return false; } }
async function enable() {
  if (!support().notif) return toast("Este navegador não oferece notificações.");
  const p = await Notification.requestPermission();
  if (p !== "granted") { toast("Permissão não concedida."); return X.render(); }
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone; if (tz) { (S.get().notif.prefs = S.get().notif.prefs || {}).tz = tz; S.save(); }
  try { if (X.api && CONFIG.VAPID_PUBLIC_KEY) await subscribePush(); toast("Notificações ativadas."); } catch (e) { toast("Permissão ok, mas o push falhou: " + e.message); }
  X.render();
}
async function show(r) {
  const o = { body: r.body, tag: r.key, icon: "icon-192.png", badge: "icon-192.png", data: { tab: r.tab } };
  try { const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration(); if (reg) return reg.showNotification(r.title, o); } catch (e) {}
  try { new Notification(r.title, o); } catch (e) {}
}
// Roda a cada 30 s com o app aberto: registra no histórico e mostra o que venceu (a mesma "tag" evita duplicar com o push).
export function check() {
  const n = N(), d = S.get(); let changed = false;
  const due = dueReminders(d, { nowMs: Date.now(), tz: prefs().tz, prefs: n.prefs, windowMin: 15 });
  for (const r of due) {
    if (n.hist.some(h => h.key === r.key)) continue;
    n.hist.unshift({ key: r.key, title: r.title, body: r.body, tab: r.tab, at: new Date().toISOString() }); changed = true;
    if (support().perm === "granted") show(r);
  }
  if (n.hist.length > 100) n.hist.length = 100;
  if (changed) S.save();
  return due.length;
}
export function pending() { // lembretes das últimas 12 h ainda não concluídos
  const n = N(); return dueReminders(S.get(), { nowMs: Date.now(), tz: prefs().tz, prefs: n.prefs, windowMin: 720 }).filter(r => !n.done[r.key]);
}
export const pendingCount = () => { try { return pending().length; } catch (e) { return 0; } };
export function complete(key) { const n = N(); n.done[key] = true; Object.keys(n.snooze).forEach(k => { if (key.startsWith(k)) delete n.snooze[k]; }); S.save(); }
export function snooze(key, how) {
  const n = N(), r = pending().find(x => x.key === key) || n.hist.find(x => x.key === key); if (!r) return false;
  const p = prefs(), now = localNow(Date.now(), p.tz), [h, m] = p.dailyTime.split(":").map(Number);
  const mins = how === "tomorrow" ? ((Date.parse(addDays(now.date, 1) + "T00:00:00Z") - Date.parse(now.date + "T00:00:00Z")) / 60000 + h * 60 + m - now.min) : +how;
  n.done[key] = true; n.snooze[key] = { until: Date.now() + mins * 60000, title: r.title, body: r.body, tab: r.tab }; S.save(); return true;
}
const hhmm = iso => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
export function view() {
  const p = prefs(), [lv, msg] = statusText(), n = N(), s = support();
  const pend = pending(), sn = Object.entries(n.snooze).filter(([, v]) => v.until > Date.now());
  const sel = (path, val, opts) => `<select data-np="${path}">${opts.map(([v, l]) => `<option value="${v}"${String(v) === String(val) ? " selected" : ""}>${l}</option>`).join("")}</select>`;
  const chk = (path, v) => `<input type="checkbox" data-np="${path}"${v ? " checked" : ""}>`;
  return `<div class="head"><h2>Notificações</h2></div>
  <section class="card"><h3>Situação</h3><p class="${lv === "ok" ? "okc" : lv === "bad" ? "bad" : ""}">${esc(msg)}</p><div class="acts" style="justify-content:flex-start;flex-wrap:wrap">${s.perm !== "granted" && s.notif ? '<button class="btn pri" data-act="n:on">Ativar notificações</button>' : ""}${s.perm === "granted" ? '<button class="btn" data-act="n:test">Enviar teste</button>' : ""}${X.api && CONFIG.VAPID_PUBLIC_KEY && s.perm === "granted" ? '<button class="btn" data-act="n:push">Ativar push em segundo plano</button><button class="btn" data-act="n:unpush">Desativar push neste aparelho</button>' : ""}</div>
  <p class="mu">Com o app aberto, os avisos aparecem na hora. Com o app fechado, só chegam pelo push do servidor (precisa de conta, de configuração e, no iPhone, do app instalado na Tela de Início).</p></section>
  <section class="card"><h3>Pendentes (últimas 12 h)</h3>${pend.map(r => `<div class="row" style="cursor:default"><div class="t"><b>${esc(r.title)}</b><small>${esc(r.body)}</small></div><button class="btn" data-act="n:done" data-key="${esc(r.key)}">Concluir</button><button class="btn" data-act="n:snz" data-key="${esc(r.key)}">Adiar</button></div>`).join("") || '<p class="mu">Nenhum lembrete pendente.</p>'}
  ${sn.length ? `<h3 style="margin-top:14px">Adiados</h3>${sn.map(([k, v]) => `<div class="row" style="cursor:default"><div class="t"><b>${esc(v.title)}</b><small>volta às ${new Date(v.until).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</small></div><button class="btn" data-act="n:done" data-key="${esc(k)}">Cancelar</button></div>`).join("")}` : ""}</section>
  <section class="card"><h3>Preferências</h3>
  ${CATS.map(([k, l]) => `<div class="row" style="cursor:default"><label class="ckb" style="flex:1">${chk("cats." + k + ".on", p.cats[k].on)} ${l}</label>${sel("cats." + k + ".lead", p.cats[k].lead, LEADS)}</div>`).join("")}
  <div class="row" style="cursor:default"><div class="t"><b>Horário dos avisos de dia inteiro</b><small>Para itens sem horário</small></div><input type="time" data-np="dailyTime" value="${p.dailyTime}"></div>
  <div class="row" style="cursor:default"><label class="ckb" style="flex:1">${chk("summary", p.summary)} Resumo diário</label></div>
  <div class="row" style="cursor:default"><label class="ckb" style="flex:1">${chk("quiet.on", p.quiet.on)} Silêncio</label><input type="time" data-np="quiet.from" value="${p.quiet.from}"> <input type="time" data-np="quiet.to" value="${p.quiet.to}"></div>
  <p class="mu">Avisos que cairiam no silêncio são entregues quando ele termina. Fuso: ${esc(p.tz)}. Cada item de tarefa ou compromisso também pode ter a própria antecedência no formulário.</p></section>
  <section class="card"><h3>Histórico</h3>${n.hist.slice(0, 30).map(h => `<div class="row" data-act="nav" data-tab="${esc(h.tab || "home")}"><div class="t"><b>${esc(h.title)}</b><small>${esc(h.body)} · ${hhmm(h.at)}</small></div></div>`).join("") || '<p class="mu">Sem notificações ainda.</p>'}</section>`;
}
export function act(a, ds) {
  if (a === "on") return enable();
  if (a === "test") return show({ key: "teste:" + Date.now(), title: "LIFE CONTROL", body: "Notificação de teste: está funcionando.", tab: "notif" });
  if (a === "push") return subscribePush().then(() => toast("Push ativado neste aparelho."), e => toast("Falha: " + e.message));
  if (a === "unpush") return unsubscribePush().then(() => toast("Push desativado neste aparelho."));
  if (a === "done") { complete(ds.key); return X.render(); }
  if (a === "snz") { // escolher por quanto tempo adiar
    const d = document.getElementById("dlg"); d.innerHTML = `<h2>Adiar lembrete</h2><div class="acts" style="flex-direction:column;align-items:stretch">${[["10", "Em 10 minutos"], ["60", "Em 1 hora"], ["tomorrow", "Amanhã no horário diário"]].map(([m, l]) => `<button class="btn" data-act="n:snzgo" data-key="${esc(ds.key)}" data-m="${m}">${l}</button>`).join("")}<button class="btn" data-x="no">Cancelar</button></div>`; d.onclick = e => { if (e.target.closest("[data-x=no]")) d.close(); }; d.showModal(); return;
  }
  if (a === "snzgo") { document.getElementById("dlg").close(); toast(snooze(ds.key, ds.m) ? "Lembrete adiado." : "Lembrete não encontrado."); return X.render(); }
}
// Preferências: qualquer controle com data-np="caminho.no.objeto" grava em notif.prefs.
export function onChange(e) {
  const el = e.target.closest && e.target.closest("[data-np]"); if (!el) return false;
  const path = el.dataset.np.split("."), n = N(); let o = (n.prefs = n.prefs || {});
  const v = el.type === "checkbox" ? el.checked : (el.type === "time" ? el.value : (isNaN(+el.value) ? el.value : +el.value));
  path.slice(0, -1).forEach(k => { o = o[k] = o[k] || {}; }); o[path[path.length - 1]] = v; S.save(); return true;
}

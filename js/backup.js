// Backup completo com verificação de integridade (SHA-256) e restauração com confirmação.
import * as S from "./store.js";
import { esc, open, toast } from "./ui.js";

const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
export async function sha256(s) { const c = globalThis.crypto && globalThis.crypto.subtle; return c ? hex(await c.digest("SHA-256", new TextEncoder().encode(s))) : ""; }
export const counts = d => ({ tarefas: d.tasks.length, compromissos: d.events.length, trabalho: d.work.length, estudos: d.study.length, financeiro: d.fin.length, metas: d.fgoals.length, objetivos: d.goals.length, vida: d.life.length, ideias: d.ideas.length, anexos: d.attach.length });
export async function make(db) {
  const data = JSON.parse(JSON.stringify(db)); delete data.conflicts;
  return { app: "life-control", version: 3, exportedAt: new Date().toISOString(), counts: counts(data), sha256: await sha256(JSON.stringify(data)), data };
}
export async function verify(obj) {
  if (obj && obj.app === "life-control" && obj.data && Array.isArray(obj.data.tasks)) {
    if (obj.sha256) { const h = await sha256(JSON.stringify(obj.data)); if (h && h !== obj.sha256) return { ok: false, reason: "O arquivo foi alterado ou está corrompido (a verificação de integridade falhou). Nada foi restaurado." }; return { ok: true, data: obj.data }; }
    return { ok: true, data: obj.data, warn: "Este backup não tem verificação de integridade." };
  }
  if (obj && Array.isArray(obj.tasks)) return { ok: true, data: obj, warn: "Backup de versão antiga, sem verificação de integridade." };
  return { ok: false, reason: "Arquivo não reconhecido como backup do LIFE CONTROL." };
}
const fname = () => "life-control-backup-" + S.today() + ".json";
export async function exportFile() {
  const b = await make(S.get()), txt = JSON.stringify(b, null, 1);
  try { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([txt], { type: "application/json" })); a.download = fname(); document.body.appendChild(a); a.click(); a.remove(); S.markBackup(); toast("Backup gerado: " + fname()); return "file"; }
  catch (e) { try { await navigator.clipboard.writeText(txt); S.markBackup(); toast("Backup copiado. Cole em um arquivo seguro."); return "clip"; } catch (e2) { toast("Não foi possível gerar o backup neste navegador."); return null; } }
}
export function importFlow(cloud, after) {
  open(`<h2>Restaurar backup</h2><p class="mu">Escolha o arquivo .json do backup (ou cole o conteúdo). O arquivo é verificado antes de qualquer mudança.</p><label class="f"><span>Arquivo</span><input type="file" id="bkf" accept=".json,application/json"></label><label class="f"><span>ou cole aqui</span><textarea id="bk" rows="4"></textarea></label><p class="mu" id="bkm" role="status"></p><div class="acts"><span class="sp"></span><button class="btn" data-x="no">Cancelar</button><button class="btn pri" data-x="ok">Verificar</button></div>`, d => {
    const go = async txt => {
      let obj; try { obj = JSON.parse(txt); } catch (e) { return say("Não consegui ler o arquivo: não é um JSON válido."); }
      const v = await verify(obj); if (!v.ok) return say(v.reason);
      const c = counts(normalizeForCount(JSON.parse(JSON.stringify(v.data))));
      open(`<h2>Confirmar restauração</h2>${v.warn ? `<p class="bad">${esc(v.warn)}</p>` : '<p class="okc">Integridade verificada.</p>'}<p>O backup contém: ${Object.entries(c).filter(([, n]) => n).map(([k, n]) => n + " " + k).join(", ") || "nenhum registro"}.</p><p class="bad">Isto substitui TODOS os dados atuais${cloud ? ", inclusive na nuvem após a sincronização" : ""}. Uma cópia de segurança do estado atual é guardada neste aparelho antes.</p><div class="acts"><span class="sp"></span><button class="btn" data-x="no">Cancelar</button><button class="btn danger" data-x="ok">Substituir tudo</button></div>`, () => { if (S.replace(v.data)) { toast("Dados restaurados."); after && after(); } else toast("Backup inválido."); });
    };
    const say = m => { const e = document.getElementById("bkm"); if (e) e.textContent = m; };
    const f = document.getElementById("bkf").files[0], t = document.getElementById("bk").value.trim();
    if (f) f.text().then(go); else if (t) go(t); else say("Escolha um arquivo ou cole o conteúdo.");
    return false;
  });
}
function normalizeForCount(t) { ["tasks", "events", "work", "study", "fin", "fgoals", "goals", "life", "ideas", "attach"].forEach(k => { if (!Array.isArray(t[k])) t[k] = []; }); return t; }

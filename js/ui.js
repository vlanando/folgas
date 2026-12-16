// Utilitários de interface: escape de HTML, janela modal e formulários.
const dlg = () => document.getElementById("dlg");
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Abre a janela com HTML pronto. Botões usam data-x="ok|no|del". onOk(dlg) devolve false para manter aberta.
export function open(html, onOk, onDel) {
  const d = dlg(); d.innerHTML = html;
  d.onclick = e => {
    const b = e.target.closest("[data-x]"); if (!b) return;
    const x = b.dataset.x;
    if (x === "no") d.close();
    else if (x === "del") { if (!b.dataset.c) { b.dataset.c = 1; b.textContent = "Confirmar exclusão"; return; } d.close(); onDel(); }
    else if (onOk(d) !== false) d.close();
  };
  d.showModal();
}
const buttons = del => `<div class="acts">${del ? '<button class="btn danger" data-x="del">Excluir</button>' : ""}<span class="sp"></span><button class="btn" data-x="no">Cancelar</button><button class="btn pri" data-x="ok">Salvar</button></div>`;
const field = (f, v) => {
  const val = v[f.name];
  let c;
  if (f.type === "select") c = `<select name="${f.name}">${f.options.map(o => { const [k, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(k)}"${val === k ? " selected" : ""}>${esc(l)}</option>`; }).join("")}</select>`;
  else if (f.type === "textarea") c = `<textarea name="${f.name}" rows="3">${esc(val)}</textarea>`;
  else c = `<input type="${f.type || "text"}" name="${f.name}" value="${esc(val)}"${f.type === "number" ? ' step="any" inputmode="decimal"' : ""}>`;
  return `<label class="f"><span>${f.label}</span>${c}</label>`;
};
export function form({ title, fields, values = {}, onSave, onDelete }) {
  open(`<h2>${esc(title)}</h2>` + fields.map(f => field(f, values)).join("") + buttons(onDelete), d => {
    const v = {}; d.querySelectorAll("[name]").forEach(i => v[i.name] = i.value);
    const empty = f => !String(v[f.name] ?? "").trim(), nonpos = f => f.pos && !(Number(String(v[f.name]).replace(",", ".")) > 0);
    const bad = fields.find(f => ((f.req || f.name === "title") && empty(f)) || nonpos(f));
    if (bad) { const i = d.querySelector(`[name="${bad.name}"]`); if (i) i.focus(); toast("Preencha: " + bad.label.toLowerCase()); return false; }
    v.title = v.title.trim(); onSave(v);
  }, onDelete);
}
export function toast(msg) {
  const t = document.getElementById("toast"); t.textContent = msg; t.hidden = false;
  clearTimeout(toast.id); toast.id = setTimeout(() => t.hidden = true, 3500);
}

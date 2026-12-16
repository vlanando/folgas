// Anexos (foto da câmera, galeria e documentos) no Supabase Storage (bucket privado "anexos").
// O registro do anexo (S.get().attach) sincroniza como qualquer outro; o arquivo fica na nuvem.
import * as S from "./store.js";
import { esc, toast } from "./ui.js";

let X = {}; export const init = c => { X = c; };
const MAX = 10 * 1024 * 1024, OK = /^(image\/(jpeg|png|webp|heic|heif)|application\/pdf|text\/plain|application\/vnd\.openxmlformats-officedocument\.(wordprocessingml\.document|spreadsheetml\.sheet))$/;
export const enabled = () => !!(X.api && X.api.session());
const items = (k, id) => S.get().attach.filter(a => a.k === k && a.oid === id);
const size = n => n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB";
const safe = n => String(n).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9._-]+/g, "_").slice(-80) || "arquivo";
export const countFor = (k, id) => S.get().attach.filter(a => a.k === k && a.oid === id).length;

// Reduz fotos grandes do iPhone (até 1600 px, JPEG) antes de enviar. Se não conseguir decodificar, envia o original.
export async function compress(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || typeof createImageBitmap === "undefined") return file;
  try {
    const bmp = await createImageBitmap(file), sc = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    const b = await new Promise(r => c.toBlob(r, "image/jpeg", 0.82));
    return b && b.size < file.size ? new File([b], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
  } catch (e) { return file; }
}
export async function add(k, oid, file) {
  if (!enabled()) throw new Error("Entre na sua conta para anexar arquivos.");
  if (!OK.test(file.type || "")) throw new Error("Tipo de arquivo não aceito (use foto, PDF, Word, Excel ou texto).");
  const f = await compress(file);
  if (f.size > MAX) throw new Error("Arquivo maior que 10 MB.");
  const id = S.uid(), path = X.api.user().id + "/" + id + "-" + safe(f.name);
  await X.api.upload(path, f, f.type);
  S.get().attach.push({ id, k, oid, name: f.name, mime: f.type, size: f.size, path, at: new Date().toISOString() }); S.save();
  return id;
}
export async function remove(id) {
  const a = S.get().attach.find(x => x.id === id); if (!a) return;
  try { await X.api.remove(a.path); } catch (e) { if (e.code === "network") throw e; } // 404 = já não existe
  S.get().attach = S.get().attach.filter(x => x.id !== id); S.save();
}
export function purge(k, oid) { items(k, oid).forEach(a => { remove(a.id).catch(() => {}); }); } // ao excluir o item dono
export async function view(id) {
  const a = S.get().attach.find(x => x.id === id); if (!a) return;
  const blob = await X.api.download(a.path), url = URL.createObjectURL(blob);
  const v = document.createElement("div"); v.className = "viewer";
  v.innerHTML = `<div class="vbar"><b>${esc(a.name)}</b><a class="btn" href="${url}" download="${esc(a.name)}">Baixar</a><button class="btn" data-v="x">Fechar</button></div>` + (a.mime.startsWith("image/") ? `<img src="${url}" alt="${esc(a.name)}">` : /pdf/.test(a.mime) ? `<iframe src="${url}" title="${esc(a.name)}"></iframe>` : `<p class="mu" style="padding:20px">Pré-visualização indisponível. Use Baixar.</p>`);
  v.onclick = e => { if (e.target.closest("[data-v=x]")) { URL.revokeObjectURL(url); v.remove(); } };
  document.body.appendChild(v);
}
// Seção "Anexos" dentro do formulário de um item já salvo.
export function mount(k, oid) {
  const d = document.getElementById("dlg"), at = d && d.querySelector && d.querySelector(".acts"); if (!at || !at.parentNode || !document.createElement) return;
  const box = document.createElement("div"); box.className = "att"; at.parentNode.insertBefore(box, at);
  const draw = (msg = "") => {
    box.innerHTML = `<h4>Anexos</h4>` + (enabled() ? `${items(k, oid).map(a => `<div class="arow"><span>${esc(a.name)} <small class="mu">${size(a.size)}</small></span><button class="btn" data-a="v" data-id="${a.id}">Ver</button><button class="btn danger" data-a="d" data-id="${a.id}">Excluir</button></div>`).join("") || '<p class="mu">Nenhum anexo.</p>'}
      <div class="acts" style="justify-content:flex-start;flex-wrap:wrap"><label class="btn">Câmera<input type="file" accept="image/*" capture="environment" hidden data-a="f"></label><label class="btn">Galeria ou arquivo<input type="file" multiple accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx,.txt" hidden data-a="f"></label></div><p class="mu" role="status">${esc(msg)}</p>` : '<p class="mu">Entre na sua conta (nuvem) para anexar fotos e documentos.</p>');
  };
  draw();
  box.onclick = async e => {
    const b = e.target.closest("[data-a]"); if (!b || b.tagName === "INPUT") return; e.stopPropagation();
    try {
      if (b.dataset.a === "v") await view(b.dataset.id);
      else if (b.dataset.a === "d") { if (!b.dataset.c) { b.dataset.c = 1; b.textContent = "Confirmar"; return; } await remove(b.dataset.id); draw("Anexo excluído."); }
    } catch (err) { draw(err.code === "network" ? "Sem internet: tente de novo quando voltar." : err.message); }
  };
  box.onchange = async e => {
    if (!e.target.matches || !e.target.matches("input[type=file]")) return;
    const fs = [...e.target.files]; let n = 0;
    for (const f of fs) { draw("Enviando " + f.name + "..."); try { await add(k, oid, f); n++; } catch (err) { return draw(err.code === "network" ? "Anexos precisam de internet. Tente de novo quando voltar." : err.message); } }
    draw(n + (n === 1 ? " anexo adicionado." : " anexos adicionados.")); if (X.render) X.render();
  };
}

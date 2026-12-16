// Tela de entrada (cadastro, login, recuperação e nova senha). O app só aparece depois do login.
import { esc } from "./ui.js";

export function gate({ api, hashInfo, redirect, onAuth }) {
  const g = document.getElementById("gate"); document.body.classList.add("gated"); g.hidden = false;
  let mode = hashInfo && hashInfo.type === "recovery" ? "newpass" : "login", busy = false;
  const T = { login: "Entrar", signup: "Criar conta", recover: "Recuperar senha", newpass: "Definir nova senha" };
  function draw(msg = "", kind = "") {
    const pw = mode !== "recover", em = mode !== "newpass";
    g.innerHTML = `<div class="gcard"><div class="brand"><b>LIFE CONTROL</b><small>Personal Life Management System</small></div>
    ${mode === "login" || mode === "signup" ? `<div class="chips"><button class="chip${mode === "login" ? " on" : ""}" data-g="login">Entrar</button><button class="chip${mode === "signup" ? " on" : ""}" data-g="signup">Criar conta</button></div>` : `<h2>${T[mode]}</h2>`}
    <form id="gf" novalidate>${em ? `<label class="f"><span>E-mail</span><input type="email" id="ge" autocomplete="username" inputmode="email" autocapitalize="none" required></label>` : ""}
    ${pw ? `<label class="f"><span>${mode === "newpass" ? "Nova senha" : "Senha"} (mínimo 8 caracteres)</span><input type="password" id="gp" autocomplete="${mode === "login" ? "current-password" : "new-password"}" required minlength="8"></label>` : ""}
    ${mode === "signup" || mode === "newpass" ? `<label class="f"><span>Repita a senha</span><input type="password" id="gp2" autocomplete="new-password" required></label>` : ""}
    <p class="gmsg ${kind}" role="alert">${esc(msg)}</p><button class="btn pri" id="gs" type="submit"${busy ? " disabled" : ""}>${busy ? "Aguarde..." : T[mode]}</button></form>
    ${mode === "login" ? '<p><button class="link" data-g="recover">Esqueci minha senha</button></p>' : ""}${mode === "recover" ? '<p><button class="link" data-g="login">Voltar</button></p>' : ""}</div>`;
    const f = document.getElementById("gf"); f.onsubmit = e => { e.preventDefault(); submit(); };
  }
  g.onclick = e => { const b = e.target.closest("[data-g]"); if (b && !busy) { mode = b.dataset.g; draw(); } };
  async function submit() {
    const v = id => { const e = document.getElementById(id); return e ? e.value : ""; }, email = v("ge").trim(), pw = v("gp");
    const err = m => { busy = false; draw(m, "bad"); }, say = (m, k = "ok") => { busy = false; draw(m, k); };
    if (mode !== "newpass" && !/^\S+@\S+\.\S+$/.test(email)) return err("Digite um e-mail válido.");
    if ((mode === "login" || mode === "signup" || mode === "newpass") && pw.length < 8) return err("A senha precisa ter pelo menos 8 caracteres.");
    if ((mode === "signup" || mode === "newpass") && pw !== v("gp2")) return err("As senhas não conferem.");
    busy = true; draw();
    try {
      if (mode === "login") { await api.signIn(email, pw); return done(); }
      if (mode === "signup") { const r = await api.signUp(email, pw, redirect); if (r.signedIn) return done(); mode = "login"; return say("Enviamos um e-mail de confirmação. Abra o link e depois entre aqui."); }
      if (mode === "recover") { await api.recover(email, redirect); mode = "login"; return say("Se o e-mail estiver cadastrado, você receberá um link para criar uma nova senha."); }
      if (mode === "newpass") { await api.updatePassword(pw, hashInfo.access_token); await api.adopt(hashInfo); history.replaceState(null, "", location.pathname); return done(); }
    } catch (e) { err(e.message); }
  }
  function done() { busy = false; g.hidden = true; g.innerHTML = ""; document.body.classList.remove("gated"); onAuth(); }
  draw();
}

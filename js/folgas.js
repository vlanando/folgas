// Sugestão de folgas do mês: reparte entre as pessoas de forma equilibrada, sem mexer em dias já preenchidos ou fechados.
const pad = n => String(n).padStart(2, "0");
export function suggest(F, y, m, perDay = 1, perSun = 1) {
  const people = F.people, key = d => `${y}-${pad(m + 1)}-${pad(d)}`, n = new Date(y, m + 1, 0).getDate();
  const cnt = {}, prev = {}, last = {}; people.forEach(p => { cnt[p] = 0; prev[p] = 0; last[p] = -9; });
  const pm = m === 0 ? 11 : m - 1, py = m === 0 ? y - 1 : y;
  for (const k in F.days) { const mine = k.startsWith(`${y}-${pad(m + 1)}-`), before = k.startsWith(`${py}-${pad(pm + 1)}-`); F.days[k].f.forEach(p => { if (p in cnt) { if (mine) cnt[p]++; if (before) prev[p]++; } }); }
  const out = {}, add = {}; people.forEach(p => add[p] = 0);
  for (let d = 1; d <= n; d++) {
    const cur = F.days[key(d)]; if (cur && (cur.c || cur.f.length)) continue;
    const want = Math.min(people.length, new Date(y, m, d).getDay() === 0 ? perSun : perDay), pick = [];
    const order = people.slice().sort((a, b) => (cnt[a] + add[a]) - (cnt[b] + add[b]) || (last[a] === d - 1) - (last[b] === d - 1) || prev[a] - prev[b] || last[a] - last[b] || people.indexOf(a) - people.indexOf(b));
    for (const p of order) { if (pick.length < want) pick.push(p); }
    pick.forEach(p => { add[p]++; last[p] = d; }); out[key(d)] = pick;
  }
  return { days: out, per: add };
}

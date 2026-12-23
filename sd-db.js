// Small data layer for the Geethanjali service desk on Supabase.
// It gives the page the same doc()/collection() calls it used inside Claude.
(function () {
  const T = 'sd_docs';
  const css = `#sdGate{position:fixed;inset:0;z-index:50;background:var(--bg);display:grid;place-items:center;padding:20px}
#sdGate form{width:min(100%,380px);border:1px solid var(--line);border-radius:16px;padding:22px;background:var(--panel)}
#sdGate h2{margin:0 0 6px}#sdGate .row{display:block}#sdGate .row>div{margin-bottom:12px}`;
  function gate(html) {
    let g = document.getElementById('sdGate');
    if (!g) { const st = document.createElement('style'); st.textContent = css; document.head.append(st); g = document.createElement('div'); g.id = 'sdGate'; document.body.append(g); }
    g.innerHTML = html; return g;
  }
  function showSetup() {
    gate('<form><h2>Setup not finished</h2><p class="note">Add your Supabase Project URL and anon key in config.js, then reload this page.</p></form>');
  }
  function login(sb) {
    return new Promise(resolve => {
      const g = gate(`<form id="sdLogin" novalidate><h2>Service desk</h2><p class="note">Geethanjali Associates</p>
<div class="row"><div><label for="sdEmail">Email</label><input id="sdEmail" type="email" autocomplete="username" required></div>
<div><label for="sdPass">Password</label><input id="sdPass" type="password" autocomplete="current-password" required></div></div>
<button class="btn red" type="submit" style="width:100%">Sign in</button><p class="msg bad" id="sdErr"></p></form>`);
      g.querySelector('form').addEventListener('submit', async e => {
        e.preventDefault();
        const btn = g.querySelector('button'); btn.disabled = true; g.querySelector('#sdErr').textContent = '';
        const { data, error } = await sb.auth.signInWithPassword({ email: g.querySelector('#sdEmail').value.trim(), password: g.querySelector('#sdPass').value });
        btn.disabled = false;
        if (error) { g.querySelector('#sdErr').textContent = 'Wrong email or password.'; return; }
        g.remove(); resolve(data.session);
      });
    });
  }
  function addLogout(sb) {
    const who = document.querySelector('header .who'); if (!who) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn ghost sm'; b.textContent = 'Sign out';
    b.style.marginInlineStart = '10px';
    b.onclick = async () => { await sb.auth.signOut(); location.reload(); };
    who.append(b);
  }
  function makeDb(sb) {
    const subs = [];
    const now = () => new Date().toISOString();
    async function fetchColl(coll) {
      const out = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await sb.from(T).select('id,data').eq('coll', coll).range(from, from + 999);
        if (error) throw error; out.push(...data); if (data.length < 1000) break;
      }
      return out;
    }
    async function run(s) {
      try {
        if (s.id == null) {
          const rows = await fetchColl(s.coll);
          s.cb({ metadata: { fromCache: false }, docs: rows.map(r => ({ id: r.id, data: () => r.data })) });
        } else {
          const { data, error } = await sb.from(T).select('data').eq('coll', s.coll).eq('id', s.id).maybeSingle();
          if (error) throw error;
          s.cb({ metadata: { fromCache: false }, exists: !!data, data: () => (data ? data.data : undefined) });
        }
      } catch (e) { if (s.err) s.err(e); }
    }
    const refresh = coll => subs.filter(s => s.coll === coll).forEach(run);
    // look for changes made on other devices every 30 seconds, and when the page comes back into view
    setInterval(() => { if (!document.hidden) subs.forEach(run); }, 30000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) subs.forEach(run); });
    function doc(path) {
      const i = path.indexOf('/'), coll = path.slice(0, i), id = path.slice(i + 1);
      return {
        onSnapshot(cb, err) { const s = { coll, id, cb, err }; subs.push(s); run(s); return () => subs.splice(subs.indexOf(s), 1); },
        async set(d) { const { error } = await sb.from(T).upsert({ coll, id, data: d, updated_at: now() }); if (error) throw error; refresh(coll); },
        async update(p) {
          const { data, error } = await sb.from(T).select('data').eq('coll', coll).eq('id', id).maybeSingle();
          if (error) throw error; if (!data) throw new Error('Not found');
          const { error: e2 } = await sb.from(T).update({ data: { ...data.data, ...p }, updated_at: now() }).eq('coll', coll).eq('id', id);
          if (e2) throw e2; refresh(coll);
        },
        async delete() { const { error } = await sb.from(T).delete().eq('coll', coll).eq('id', id); if (error) throw error; refresh(coll); }
      };
    }
    return { doc, collection: coll => ({ onSnapshot(cb, err) { const s = { coll, id: null, cb, err }; subs.push(s); run(s); return () => subs.splice(subs.indexOf(s), 1); } }) };
  }
  self.sdConnect = async function () {
    const cfg = self.SD_CONFIG || {};
    if (!cfg.url || /PASTE/.test(cfg.url) || !cfg.anonKey || /PASTE/.test(cfg.anonKey) || !self.supabase) { showSetup(); return null; }
    const sb = self.supabase.createClient(cfg.url, cfg.anonKey);
    let { data: { session } } = await sb.auth.getSession();
    if (!session) session = await login(sb);
    addLogout(sb);
    return makeDb(sb);
  };
})();

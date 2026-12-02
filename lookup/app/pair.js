(async () => {
  const s = await lu.settings();
  const $ = (id) => document.getElementById(id);
  $('host').value = s.host;
  $('name').value = s.name || '';
  $('code').addEventListener('input', () => { $('code').value = $('code').value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6); });
  const go = async () => {
    const code = $('code').value;
    if (code.length !== 6) { $('msg').textContent = 'The code is 6 characters.'; $('msg').className = 'bad'; return; }
    $('go').disabled = true; $('msg').className = ''; $('msg').textContent = 'Pairing…';
    const r = await lu.pair({ code, name: $('name').value || 'Look Up', host: $('host').value });
    $('go').disabled = false;
    if (r.ok) { $('msg').className = 'good'; $('msg').textContent = 'Paired. Look Up lives in the tray now (the eye by the clock).'; }
    else { $('msg').className = 'bad'; $('msg').textContent = r.error; }
  };
  $('go').addEventListener('click', go);
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
})();

function showToast(message) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2000);
}

function setLoading(loading) {
  const btn = document.getElementById('shorten');
  btn.disabled = loading;
  btn.textContent = loading ? 'Shortening…' : 'Shorten URL';
}

function isValidHttpUrl(value) {
  try {
    const u = new URL(value);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch { return false; }
}

async function shorten() {
  const url = document.getElementById('url').value.trim();
  const customAlias = document.getElementById('alias').value.trim() || undefined;
  const daysStr = document.getElementById('days').value.trim();
  const expiresInDays = daysStr ? Number(daysStr) : undefined;
  const result = document.getElementById('result');
  const shortUrlEl = document.getElementById('shortUrl');
  const metaEl = document.getElementById('meta');
  const copyBtn = document.getElementById('copy');

  if (!isValidHttpUrl(url)) {
    showToast('Please enter a valid http/https URL');
    return;
  }

  setLoading(true);
  result.classList.remove('show');
  try {
    const res = await fetch('/api/shorten', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'Idempotency-Key': crypto.randomUUID()
      },
      body: JSON.stringify({ url, customAlias, expiresInDays })
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Failed to shorten');
      return;
    }
    const shortUrl = `${location.origin}/${data.code}`;
    shortUrlEl.innerHTML = `<a href="/${data.code}" target="_blank">${shortUrl}</a>`;
    metaEl.textContent = `Clicks: ${data.click_count || 0}${data.expires_at ? ` | Expires: ${new Date(data.expires_at).toLocaleString()}` : ''}`;
    result.classList.add('show');
    copyBtn.onclick = async () => {
      try { await navigator.clipboard.writeText(shortUrl); showToast('Copied to clipboard'); } catch { showToast('Copy failed'); }
    };

    // Load stats
    const statsRes = await fetch(`/api/stats/${data.code}`);
    const statsData = await statsRes.json();
    const statsDiv = document.getElementById('stats');
    const rows = (statsData.clicks || []).map(c => `<tr><td>${new Date(c.clicked_at).toLocaleString()}</td><td>${c.ip || ''}</td><td>${(c.user_agent || '').slice(0,80)}</td></tr>`).join('');
    statsDiv.innerHTML = `<h3>Recent Clicks</h3><table><thead><tr><th>Time</th><th>IP</th><th>User-Agent</th></tr></thead><tbody>${rows || '<tr><td colspan="3" class="muted">No clicks yet</td></tr>'}</tbody></table>`;
  } catch (e) {
    showToast('Unexpected error');
  } finally {
    setLoading(false);
  }
}

document.getElementById('shorten').addEventListener('click', shorten);
document.getElementById('url').addEventListener('keydown', (e) => { if (e.key === 'Enter') shorten(); });



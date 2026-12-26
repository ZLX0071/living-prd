// Simulated scope only. Production must revalidate access with the server.
export function draftStore(scope, count, preview) {
  const key = 'proof:shortlist:v2.2';
  const until = start => start + 15 * 60 * 1000;
  const fresh = start => Number.isSafeInteger(start) && start <= Date.now() && Date.now() < until(start);
  function clear() {
    if (preview) return true;
    try { sessionStorage.removeItem(key); return true; }
    catch { return false; }
  }
  function read() {
    if (preview) return null;
    let raw;
    try {
      for (const old of ['proof:shortlist','proof:shortlist:v2.1']) sessionStorage.removeItem(old);
      raw = sessionStorage.getItem(key);
    } catch {
      this.error = '存储不可用，仍可在本页选片。';
      return null;
    }
    if (raw === null) return null;
    try {
      const d = JSON.parse(raw);
      if (d.scope === scope && fresh(d.start) && Array.isArray(d.ids) &&
          d.ids.length >= 1 && d.ids.length <= 2 && new Set(d.ids).size === d.ids.length &&
          d.ids.every(i => Number.isInteger(i) && i >= 0 && i < count)) return d;
    } catch { /* Invalid records must not prevent picking. */ }
    this.error = clear() ? '暂存已过期或无效，请重新选片。' : '无法清除，请清理浏览器站点数据。';
    return null;
  }
  function write(start,ids) {
    if (preview || !fresh(start)) return false;
    try { sessionStorage.setItem(key,JSON.stringify({scope,start,ids})); return true; }
    catch { return false; }
  }
  return {read,write,clear,until,fresh};
}

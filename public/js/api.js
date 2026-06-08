const API = {
  base: 'http://localhost:3000/api',

  async get(path) {
    const r = await fetch(this.base + path);
    if (!r.ok) throw await r.json();
    return r.json();
  },
  async post(path, data) {
    const r = await fetch(this.base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    if (!r.ok) throw await r.json();
    return r.json();
  },
  async postForm(path, formData) {
    const r = await fetch(this.base + path, { method: 'POST', body: formData });
    if (!r.ok) throw await r.json();
    return r.json();
  },
  async put(path, data) {
    const r = await fetch(this.base + path, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    if (!r.ok) throw await r.json();
    return r.json();
  },
  async putForm(path, formData) {
    const r = await fetch(this.base + path, { method: 'PUT', body: formData });
    if (!r.ok) throw await r.json();
    return r.json();
  },
  async patch(path, data) {
    const r = await fetch(this.base + path, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    if (!r.ok) throw await r.json();
    return r.json();
  },
  async del(path) {
    const r = await fetch(this.base + path, { method: 'DELETE' });
    if (!r.ok) throw await r.json();
    return r.json();
  },

  exportUrl(path) { return this.base + path; }
};

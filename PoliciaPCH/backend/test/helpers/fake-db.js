// Banco EM MEMÓRIA que entende só os comandos SQL usados nos testes de mídia. Comando desconhecido => erro (evita teste "passando" por engano).
// ATENÇÃO: isto NÃO valida o SQL contra um PostgreSQL de verdade.
const norm = s => s.replace(/\s+/g, ' ').trim()
export function createFakeDb() {
  const s = { media: new Map(), queue: new Map(), pub: new Map(), doc: new Map(), scr: new Map(), div: new Map(), banners: new Map(), settings: { system_name: 'X' }, audit: [], failInsertMedia: false, nextId: 1 }
  const tbl = { publications: s.pub, documents: s.doc, scripts: s.scr, divisions: s.div, profile_banners: s.banners }
  const used = id => [...s.pub.values(), ...s.doc.values(), ...s.scr.values()].some(r => r.image_public_id === id || (r.body || '').includes(id)) || [...s.div.values(), ...s.banners.values()].some(r => r.image_public_id === id) || JSON.stringify(s.settings).includes(id)
  async function query(text, p = []) {
    const q = norm(text); const rows = x => ({ rows: x, rowCount: x.length }); let m
    if (['begin', 'commit', 'rollback'].includes(q)) return rows([])
    if (q.startsWith('insert into media_files')) { if (s.failInsertMedia) throw new Error('falha simulada no banco'); s.media.set(p[0], { public_id: p[0], url: p[1], format: p[2], bytes: p[3], width: p[4], height: p[5], uploaded_by: p[6], created_at: p[7] ?? new Date() }); return rows([]) }
    if (q.startsWith('select url from media_files where public_id=$1')) { const r = s.media.get(p[0]); return rows(r ? [{ url: r.url }] : []) }
    if (q.startsWith('select public_id from media_files where public_id=any($1)')) return rows(p[0].filter(id => s.media.has(id)).map(public_id => ({ public_id })))
    if (q.startsWith('select ( exists(select 1 from publications')) return rows([{ used: used(p[0]) }])
    if (q.startsWith('delete from media_files where public_id=$1')) { s.media.delete(p[0]); return rows([]) }
    if (q.startsWith('delete from media_cleanup_queue where public_id=$1')) { s.queue.delete(p[0]); return rows([]) }
    if (q.startsWith('insert into media_cleanup_queue')) { const o = s.queue.get(p[0]); s.queue.set(p[0], { public_id: p[0], attempts: o ? o.attempts + 1 : 0, last_error: p[1] }); return rows([]) }
    if (q.startsWith('select public_id from media_cleanup_queue')) return rows([...s.queue.values()].map(r => ({ public_id: r.public_id })))
    if (q.startsWith('select public_id from media_files where created_at<now()')) return rows([...s.media.values()].filter(r => r.created_at < new Date(Date.now() - p[0] * 3600e3)).map(r => ({ public_id: r.public_id })))
    if (q.startsWith('insert into audit_log')) { s.audit.push(p); return rows([]) }
    if ((m = q.match(/^select image_public_id,body from (\w+) where id=\$1 for update$/))) { const r = tbl[m[1]].get(Number(p[0])); return rows(r ? [{ image_public_id: r.image_public_id, body: r.body }] : []) }
    if (q.startsWith('insert into publications')) { const id = s.nextId++; s.pub.set(id, { id, title: p[0], summary: p[1], body: p[2], image_url: p[3], image_public_id: p[4] }); return rows([{ id }]) }
    if (q.startsWith('insert into documents')) { const id = s.nextId++; s.doc.set(id, { id, title: p[0], body: p[2], image_url: p[4], image_public_id: p[5] }); return rows([{ id }]) }
    if (q.startsWith('insert into scripts')) { const id = s.nextId++; s.scr.set(id, { id, title: p[0], body: p[2], image_url: p[4], image_public_id: p[5] }); return rows([{ id }]) }
    if (q.startsWith('update publications set')) { const r = s.pub.get(Number(p[6])); Object.assign(r, { title: p[0], summary: p[1], body: p[2], image_url: p[3], image_public_id: p[4] }); return rows([]) }
    if (q.startsWith('update documents set')) { const r = s.doc.get(Number(p[3])); Object.assign(r, { title: p[0], body: p[2], image_url: p[4], image_public_id: p[5] }); return rows([]) }
    if (q.startsWith('update scripts set')) { const r = s.scr.get(Number(p[3])); Object.assign(r, { title: p[0], body: p[2], image_url: p[4], image_public_id: p[5] }); return rows([]) }
    if ((m = q.match(/^delete from (publications|documents|scripts) where id=\$1 returning title,image_public_id,body$/))) { const t = tbl[m[1]]; const r = t.get(Number(p[0])); t.delete(Number(p[0])); return rows(r ? [{ title: r.title, image_public_id: r.image_public_id, body: r.body }] : []) }
    if (q.startsWith('select name,description,image_url,image_public_id from divisions where id=$1 for update')) { const r = s.div.get(Number(p[0])); return rows(r ? [{ ...r }] : []) } // cópia, como o PostgreSQL devolve
    if (q.startsWith('update divisions set description=coalesce')) { const r = s.div.get(Number(p[3])); if (p[1]) { r.image_url = p[2]; r.image_public_id = p[4] } return rows([]) }
    if (q.startsWith('select name,image_public_id from divisions where id=$1 for update')) { const r = s.div.get(Number(p[0])); return rows(r ? [{ ...r }] : []) }
    if (q.startsWith('delete from user_divisions')) return rows([])
    if (q.startsWith('delete from divisions where id=$1')) { s.div.delete(Number(p[0])); return rows([]) }
    if (q.startsWith("select value from settings where key='general' for update")) return rows([{ value: s.settings }])
    if (q.startsWith("select value from settings where key='general'")) return rows([{ value: s.settings }])
    if (q.startsWith("insert into settings(key,value) values('general'")) { s.settings = JSON.parse(p[0]); return rows([]) }
    if (q.startsWith('select coalesce(max(sort_order),0)+1 next from profile_banners')) return rows([{ next: s.banners.size + 1 }])
    if (q.startsWith('insert into profile_banners')) { const id = s.nextId++; s.banners.set(id, { id, name: p[0], image_url: p[1], image_public_id: p[2] }); return rows([{ id, name: p[0], imageUrl: p[1] }]) }
    if (q.startsWith('delete from profile_banners where id=$1 returning')) { const r = s.banners.get(Number(p[0])); s.banners.delete(Number(p[0])); return rows(r ? [{ id: r.id, name: r.name, imageUrl: r.image_url, publicId: r.image_public_id }] : []) }
    throw new Error('SQL não previsto no fake: ' + q.slice(0, 120))
  }
  return { state: s, query, async connect() { return { query, release() {} } } }
}
export function createFakeDriver() {
  const d = { uploads: [], destroyed: [], failUpload: null, failDestroy: false, destroyResult: 'ok', tamper: null, counter: 0,
    async upload(buffer, { folder, publicId }) { if (d.failUpload) throw d.failUpload; d.uploads.push({ folder, publicId, size: buffer.length }); const id = `${folder}/${publicId}`
      const r = { public_id: id, secure_url: `https://res.cloudinary.com/testcloud/image/upload/v${1700000000 + ++d.counter}/${id}.png`, format: 'png', bytes: buffer.length, width: 10, height: 10 }; return d.tamper ? d.tamper(r) : r },
    async destroy(id) { if (d.failDestroy) throw new Error('cloudinary fora do ar'); d.destroyed.push(id); return { result: d.destroyResult } } }
  return d
}
export const PNG = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(64)])

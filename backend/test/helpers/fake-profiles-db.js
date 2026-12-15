// Banco EM MEMÓRIA só para os fluxos de perfil sem conta (operações, cadastro, verificação, aprovação). Comando desconhecido => erro.
// Emula rollback (a transação desfaz tudo) e os índices únicos de users.nick e users.habbo_unique_id.
// ATENÇÃO: não valida o SQL contra um PostgreSQL de verdade.
const norm = s => s.replace(/\s+/g, ' ').trim()
export function createProfilesDb() {
  const s = { users: [], ranks: [{ id: 1, name: 'Soldado', sort_order: 1, is_default: true }, { id: 2, name: 'Cabo', sort_order: 2 }, { id: 3, name: 'Sargento', sort_order: 3 }, { id: 4, name: 'Capitão', sort_order: 4 }],
    ops: [], blacklist: [], codes: [], audit: [], notifications: [], nextId: 1, beforeInsertUser: null }
  let snapshot = null
  const rank = id => s.ranks.find(r => r.id === id)
  const byNick = n => s.users.find(u => u.nick.toLowerCase() === String(n).toLowerCase()); const byHabbo = h => s.users.find(u => u.habbo_unique_id === h)
  const view = u => u && { id: u.id, nick: u.nick, status: u.status, rank_id: u.rank_id, habboId: u.habbo_unique_id, rank: rank(u.rank_id)?.name ?? null, sort_order: rank(u.rank_id)?.sort_order ?? null }
  const addUser = u => { if (byNick(u.nick) || byHabbo(u.habbo_unique_id)) return null; const row = { id: s.nextId++, password_hash: null, rank_id: null, joined_at: null, auto_created_at: null, status_reason: null, status_changed_at: null, habbo_verified_at: null, token_version: 0, approved_at: null, updated_at: new Date(), ...u }; s.users.push(row); return row }
  const rows = x => ({ rows: x, rowCount: x.length })
  async function query(text, p = []) {
    const q = norm(text); let m
    if (q === 'begin') { snapshot = structuredClone({ users: s.users, ops: s.ops, blacklist: s.blacklist, codes: s.codes, notifications: s.notifications, audit: s.audit, nextId: s.nextId }); return rows([]) }
    if (q === 'commit') { snapshot = null; return rows([]) }
    if (q === 'rollback') { if (snapshot) Object.assign(s, snapshot); snapshot = null; return rows([]) }
    if (q === 'select 1 from users where nick=$1') return rows(byNick(p[0]) ? [{ '?column?': 1 }] : [])
    if (q.includes('where u.nick=$1 for update of u')) return rows(byNick(p[0]) ? [view(byNick(p[0]))] : [])
    if (q.includes('where u.habbo_unique_id=$1 for update of u')) return rows(byHabbo(p[0]) ? [view(byHabbo(p[0]))] : [])
    if (q.startsWith("insert into users(nick,habbo_unique_id,status,auto_created_at) values($1,$2,'sem_conta',now()) on conflict do nothing")) { s.beforeInsertUser?.(p); addUser({ nick: p[0], habbo_unique_id: p[1], status: 'sem_conta', auto_created_at: new Date() }); return rows([]) }
    if (q.startsWith('select id,name,sort_order from ranks where name=$1')) return rows(s.ranks.filter(r => r.name === p[0]))
    if (q.startsWith('update users set rank_id=$1,updated_at=now() where id=$2')) { s.users.find(u => u.id === p[1]).rank_id = p[0]; return rows([]) }
    if (q.startsWith("update users set status='bloqueado'")) { Object.assign(s.users.find(u => u.id === p[2]), { status: 'bloqueado', status_reason: p[0] }); return rows([]) }
    if (q.startsWith('insert into blacklist')) { s.blacklist = s.blacklist.filter(b => b.nick.toLowerCase() !== p[0].toLowerCase()); s.blacklist.push({ nick: p[0], habbo_unique_id: p[1], reason: p[2], active: true }); return rows([]) }
    if (q.startsWith('insert into operations')) { const o = { id: s.nextId++, kind: p[0], target_user_id: p[1], target_nick: p[2], target_habbo_id: p[3], target_rank_label: p[4], detail: p[5], comment: p[6], created_by: p[8], from_rank_id: p[9], to_rank_id: p[10], annulled_at: null }; s.ops.push(o); return rows([{ id: o.id, created_at: new Date() }]) }
    if (q.startsWith('insert into audit_log')) { s.audit.push(p); return rows([]) }
    if (q.startsWith('insert into notifications')) { s.notifications.push({ user_id: p[0], text: p[1] }); return rows([]) }
    if (q.startsWith('select * from operations where id=$1 for update')) return rows(s.ops.filter(o => o.id === p[0]))
    if (q.startsWith('select id,nick,status,rank_id,status_reason from users where id=$1 for update')) return rows(s.users.filter(u => u.id === p[0]))
    if (q.startsWith('update blacklist set active=false where nick=$1')) { s.blacklist.filter(b => b.nick.toLowerCase() === String(p[0]).toLowerCase()).forEach(b => { b.active = false }); return rows([]) }
    if (q.startsWith("update users set status=case when password_hash is null then 'sem_conta' else 'ativo' end")) { const u = s.users.find(x => x.id === p[1]); Object.assign(u, { status: u.password_hash === null ? 'sem_conta' : 'ativo', status_reason: null }); return rows([]) }
    if (q.startsWith('update operations set annulled_at=now()')) { s.ops.find(o => o.id === p[2]).annulled_at = new Date(); return rows([]) }
    // ---- cadastro
    if (q.startsWith('select 1 from blacklist where active and (nick=$1 or habbo_unique_id=$2)')) { const hit = s.blacklist.find(b => b.active && (b.nick.toLowerCase() === String(p[0]).toLowerCase() || (p[1] && b.habbo_unique_id === p[1]))); return rows(hit ? [{ '?column?': 1 }] : []) }
    if (q.startsWith('select id,habbo_unique_id,(status=')) { const f = s.users.filter(u => u.nick.toLowerCase() === p[0].toLowerCase() || u.habbo_unique_id === p[1]); const old = d => d && Date.now() - new Date(d).getTime() > 7 * 86400e3
      return rows(f.map(u => ({ id: u.id, habbo_unique_id: u.habbo_unique_id, can_retry: (u.status === 'pendente' && !u.habbo_verified_at && Date.now() - u.updated_at.getTime() > 30 * 60e3) || (u.status === 'recusado' && old(u.status_changed_at)), can_claim: u.status === 'sem_conta' && !(u.status_reason === 'Cadastro recusado' && !old(u.status_changed_at)) }))) }
    if (q.startsWith("insert into users(nick,habbo_unique_id,password_hash,status) values($1,$2,$3,'pendente') returning id")) { const u = addUser({ nick: p[0], habbo_unique_id: p[1], password_hash: p[2], status: 'pendente' }); return rows([{ id: u.id }]) }
    if (q.startsWith('update users set password_hash=$1,nick=$3,habbo_verified_at=null')) { Object.assign(s.users.find(u => u.id === p[1]), { password_hash: p[0], nick: p[2], habbo_verified_at: null }); return rows([]) }
    if (q.startsWith("update users set password_hash=$1,status='pendente',habbo_verified_at=null")) { Object.assign(s.users.find(u => u.id === p[1]), { password_hash: p[0], status: 'pendente', habbo_verified_at: null }); return rows([]) }
    if (q.startsWith("delete from verification_codes where user_id=$1 and purpose='cadastro'")) { s.codes = s.codes.filter(c => c.user_id !== p[0]); return rows([]) }
    if (q.startsWith("insert into verification_codes(user_id,purpose,code,expires_at) values($1,'cadastro'")) { s.codes.push({ id: s.nextId++, user_id: p[0], code: p[1], attempts: 0, used_at: null }); return rows([]) }
    if (q.startsWith('select id,habbo_unique_id,token_version from users where nick=$1')) { const u = byNick(p[0]); return rows(u ? [{ id: u.id, habbo_unique_id: u.habbo_unique_id, token_version: u.token_version }] : []) }
    if (q.startsWith('select id,code,attempts from verification_codes where user_id=$1 and purpose=$2')) return rows(s.codes.filter(c => c.user_id === p[0] && !c.used_at).slice(-1))
    if (q.startsWith('update verification_codes set attempts=attempts+1')) { s.codes.find(c => c.id === p[0]).attempts++; return rows([]) }
    if (q.startsWith('update verification_codes set used_at=now()')) { s.codes.find(c => c.id === p[0]).used_at = new Date(); return rows([]) }
    if (q.startsWith("update users set habbo_verified_at=now(),status=case when status='sem_conta' then 'pendente'")) { const u = s.users.find(x => x.id === p[0]); u.habbo_verified_at = new Date(); if (u.status === 'sem_conta') u.status = 'pendente'; return rows([]) }
    if (q.startsWith('select id,password_hash,status,locked_until,token_version from users where nick=$1')) { const u = byNick(p[0]); return rows(u ? [{ id: u.id, password_hash: u.password_hash, status: u.status, locked_until: null, token_version: 0 }] : []) }
    if (q.startsWith('update users set failed_attempts=')) return rows([])
    if (q.startsWith('insert into access_logs')) return rows([])
    // ---- aprovação / recusa
    if (q.startsWith("select id,nick,habbo_unique_id,habbo_verified_at,rank_id,auto_created_at from users where id=$1 and status='pendente' for update")) return rows(s.users.filter(u => u.id === p[0] && u.status === 'pendente'))
    if (q.startsWith('select id,name from ranks where is_default')) return rows(s.ranks.filter(r => r.is_default))
    if (q.startsWith('select o.id,r2.id rank_id')) return rows([])
    if (q.startsWith('select id,name from ranks where id=$1')) return rows(s.ranks.filter(r => r.id === p[0]))
    if (q.startsWith("update users set status='ativo',rank_id=$1,joined_at=coalesce(joined_at,current_date)")) { Object.assign(s.users.find(u => u.id === p[2]), { status: 'ativo', rank_id: p[0], joined_at: s.users.find(u => u.id === p[2]).joined_at ?? new Date() , approved_at: new Date() }); return rows([]) }
    if (q.startsWith("update users set status='sem_conta',password_hash=null")) { Object.assign(s.users.find(u => u.id === p[1]), { status: 'sem_conta', password_hash: null, habbo_verified_at: null, status_reason: 'Cadastro recusado', status_changed_at: new Date() }); return rows([]) }
    if (q.startsWith("update users set status='recusado'")) { Object.assign(s.users.find(u => u.id === p[1]), { status: 'recusado', status_changed_at: new Date() }); return rows([]) }
    if (q.startsWith('update operations set target_user_id=$1')) return rows([])
    throw new Error('SQL não previsto no fake: ' + q.slice(0, 140))
  }
  return { state: s, query, addUser, async connect() { return { query, release() {} } } }
}

import { z } from 'zod'; import { q, tx } from '../config/database.js'; import { AppError, wrap, idParam } from '../utils/http.js'; import { audit } from '../utils/log.js'
const body = z.object({ name: z.string().trim().min(2).max(40), abbr: z.string().trim().min(1).max(10), category: z.string().trim().min(1, 'Escolha a categoria.').max(30) })
const cat = z.object({ name: z.string().trim().min(2, 'Informe o nome da categoria (mínimo de 2 letras).').max(30) })
const checkCat = async (c, name) => { if (!(await c.query('select 1 from rank_categories where name=$1', [name])).rowCount) throw new AppError(400, 'Categoria inválida. Crie-a em Gerenciar categorias.') }
const LIST = `select r.id,r.name,r.abbr,r.category,r.sort_order "order",(select count(*)::int from users u where u.rank_id=r.id and u.status in ('ativo','suspenso')) active from ranks r order by r.sort_order`
export const list = wrap(async (req, res) => res.json(await q(LIST)))
export const create = wrap(async (req, res) => { const b = body.parse(req.body)
  const r = await tx(async c => { await checkCat(c, b.category); const { rows: [{ m }] } = await c.query('select coalesce(max(sort_order),0)+1 m from ranks'); const { rows: [x] } = await c.query('insert into ranks(name,abbr,category,sort_order) values($1,$2,$3,$4) returning id', [b.name, b.abbr, b.category, m]); await audit(c, { req, type: 'Configuração', action: 'Criou patente', target: b.name, after: b }); return x }); res.status(201).json(r) })
export const update = wrap(async (req, res) => { const id = idParam(req); const b = body.parse(req.body)
  await tx(async c => { const { rows: [o] } = await c.query('select name,abbr,category from ranks where id=$1 for update', [id]); if (!o) throw new AppError(404, 'Patente não encontrada.'); await checkCat(c, b.category); await c.query('update ranks set name=$1,abbr=$2,category=$3 where id=$4', [b.name, b.abbr, b.category, id]); await audit(c, { req, type: 'Configuração', action: 'Editou patente', target: b.name, before: o, after: b }) }); res.json({ ok: true }) })
export const reorder = wrap(async (req, res) => { const b = z.object({ ids: z.array(z.number().int()).min(1).max(100) }).parse(req.body) // 1ª posição = menor patente
  await tx(async c => { const { rows: [{ n }] } = await c.query('select count(*)::int n from ranks'); if (new Set(b.ids).size !== n || b.ids.length !== n) throw new AppError(400, 'Lista de patentes incompleta.')
    await c.query('update ranks set sort_order=x.pos from unnest($1::int[]) with ordinality as x(id,pos) where ranks.id=x.id', [b.ids]); await audit(c, { req, type: 'Configuração', action: 'Reordenou patentes', after: b.ids }) }); res.json({ ok: true }) })
export const remove = wrap(async (req, res) => { const id = idParam(req)
  await tx(async c => { const { rows: [r] } = await c.query(`select name,is_default,(select count(*)::int from users u where u.rank_id=ranks.id) active from ranks where id=$1 for update`, [id]); if (!r) throw new AppError(404, 'Patente não encontrada.')
    if (r.active > 0) throw new AppError(409, `Exclusão bloqueada: há ${r.active} ${r.active === 1 ? 'perfil' : 'perfis'} nesta patente (inclui desligados e perfis sem conta).`); if (r.is_default) throw new AppError(409, 'A patente inicial não pode ser excluída.')
    await c.query('delete from ranks where id=$1', [id]); await audit(c, { req, type: 'Configuração', action: 'Excluiu patente', target: r.name }) }); res.json({ ok: true }) })

// ===== Categorias de patente (criar, renomear, excluir). Renomear atualiza as patentes sozinho (chave estrangeira com ON UPDATE CASCADE). =====
export const catList = wrap(async (req, res) => res.json(await q('select c.id,c.name,(select count(*)::int from ranks r where r.category=c.name) ranks from rank_categories c order by c.sort_order,c.id')))
const dupCat = async (c, name, ignoreId = 0) => { if ((await c.query('select 1 from rank_categories where lower(name)=lower($1) and id<>$2', [name, ignoreId])).rowCount) throw new AppError(409, 'Já existe uma categoria com esse nome.') }
export const catCreate = wrap(async (req, res) => { const b = cat.parse(req.body)
  const r = await tx(async c => { await dupCat(c, b.name); const { rows: [{ m }] } = await c.query('select coalesce(max(sort_order),0)+1 m from rank_categories'); const { rows: [x] } = await c.query('insert into rank_categories(name,sort_order) values($1,$2) returning id', [b.name, m]); await audit(c, { req, type: 'Configuração', action: 'Criou categoria de patente', target: b.name }); return x }); res.status(201).json(r) })
export const catUpdate = wrap(async (req, res) => { const id = idParam(req); const b = cat.parse(req.body)
  await tx(async c => { const { rows: [o] } = await c.query('select name from rank_categories where id=$1 for update', [id]); if (!o) throw new AppError(404, 'Categoria não encontrada.'); await dupCat(c, b.name, id)
    await c.query('update rank_categories set name=$1 where id=$2', [b.name, id]); await audit(c, { req, type: 'Configuração', action: 'Renomeou categoria de patente', target: b.name, before: { name: o.name }, after: { name: b.name } }) }); res.json({ ok: true }) })
export const catRemove = wrap(async (req, res) => { const id = idParam(req)
  await tx(async c => { const { rows: [o] } = await c.query('select name,(select count(*)::int from ranks r where r.category=rank_categories.name) n from rank_categories where id=$1 for update', [id]); if (!o) throw new AppError(404, 'Categoria não encontrada.')
    if (o.n > 0) throw new AppError(409, `Exclusão bloqueada: há ${o.n} ${o.n === 1 ? 'patente' : 'patentes'} nesta categoria. Mude a categoria delas antes.`)
    await c.query('delete from rank_categories where id=$1', [id]); await audit(c, { req, type: 'Configuração', action: 'Excluiu categoria de patente', target: o.name }) }); res.json({ ok: true }) })

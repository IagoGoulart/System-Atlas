import { z } from 'zod'; import { q } from '../config/database.js'; import { AppError, idParam, wrap, uploadUrl } from '../utils/http.js'; import { audit } from '../utils/log.js'; import { media } from '../services/media.js'
const HEX = /^#[0-9a-fA-F]{6}$/; const DEF = { system_name: 'SYSTEM ATLAS', primary_color: '#1E463A', secondary_color: '#2F6F5E' }
const get = async () => ({ ...DEF, ...((await q("select value from settings where key='general'"))[0]?.value ?? {}) })
const out = v => ({ systemName: v.system_name, institutionalText: v.institutional_text ?? '', loginTitle: v.login_title ?? '', logoUrl: v.logo_url ?? null, primaryColor: v.primary_color, secondaryColor: v.secondary_color, loginBgUrl: v.login_bg_url ?? null, faviconUrl: v.favicon_url ?? null })
const profileBanners = () => q('select id,name,image_url "imageUrl" from profile_banners order by sort_order,id')
const withProfileBanners = async settings => ({ ...out(settings), profileBanners: await profileBanners() })
export const pub = wrap(async (req, res) => res.json(await withProfileBanners(await get()))) // público: a tela de login também usa
export const read = wrap(async (req, res) => res.json(await withProfileBanners(await get())))
const SLOTS = [['logoUrl', 'logo_url', 'logo_public_id'], ['loginBgUrl', 'login_bg_url', 'login_bg_public_id'], ['faviconUrl', 'favicon_url', 'favicon_public_id']]
const settingIds = s => SLOTS.map(([, , idKey]) => s[idKey]).filter(Boolean)
export const update = wrap(async (req, res) => {
  const b = z.object({ systemName: z.string().trim().min(2).max(40), institutionalText: z.string().trim().max(300), loginTitle: z.string().trim().max(60).optional(), logoUrl: uploadUrl.nullable().optional(), loginBgUrl: uploadUrl.nullable().optional(), faviconUrl: uploadUrl.nullable().optional(),
    primaryColor: z.string().regex(HEX, 'Cor principal inválida.'), secondaryColor: z.string().regex(HEX, 'Cor secundária inválida.') }).parse(req.body); const before = await get()
  const after = { ...before, system_name: b.systemName, institutional_text: b.institutionalText, login_title: b.loginTitle ?? before.login_title ?? '', primary_color: b.primaryColor, secondary_color: b.secondaryColor }; delete after.police_name
  for (const [field, urlKey, idKey] of SLOTS) { // imagem não enviada no corpo = mantém; null = remove; URL = valida e troca
    if (b[field] === undefined) { after[urlKey] = before[urlKey] ?? null; after[idKey] = before[idKey] ?? null; continue }
    const img = await media.resolve(b[field]); after[urlKey] = img.url; after[idKey] = img.publicId
  }
  await q("insert into settings(key,value) values('general',$1) on conflict (key) do update set value=excluded.value", [JSON.stringify(after)]); await audit(null, { req, type: 'Configuração', action: 'Alterou configurações gerais', target: 'Configurações Gerais', before, after })
  await media.releaseRemoved(settingIds(before), settingIds(after)) // depois de gravar; nunca derruba a requisição
  res.json({ ok: true })
})
export const addProfileBanner = wrap(async (req, res) => {
  const b = z.object({ name: z.string().trim().min(2).max(40), imageUrl: uploadUrl }).parse(req.body)
  const img = await media.resolve(b.imageUrl)
  const [{ next }] = await q('select coalesce(max(sort_order),0)+1 next from profile_banners')
  const [banner] = await q('insert into profile_banners(name,image_url,image_public_id,sort_order,created_by) values($1,$2,$3,$4,$5) returning id,name,image_url "imageUrl"', [b.name, img.url, img.publicId, next, req.user.id])
  await audit(null, { req, type: 'Configuração', action: 'Adicionou banner de perfil', target: banner.name, after: banner })
  res.status(201).json({ banner })
})
export const removeProfileBanner = wrap(async (req, res) => {
  const id = idParam(req)
  const [banner] = await q('delete from profile_banners where id=$1 returning id,name,image_url "imageUrl",image_public_id "publicId"', [id]) // quem usava volta ao banner padrão (FK on delete set null)
  if (!banner) throw new AppError(404, 'Banner não encontrado.')
  const { publicId, ...shown } = banner
  await audit(null, { req, type: 'Configuração', action: 'Removeu banner de perfil', target: banner.name, before: shown })
  await media.release(media.idsOf(publicId))
  res.json({ ok: true })
})

import { z } from 'zod'; import { q } from '../config/database.js'; import { wrap, uploadUrl } from '../utils/http.js'; import { audit } from '../utils/log.js'
const HEX = /^#[0-9a-fA-F]{6}$/; const DEF = { system_name: 'SYSTEM ATLAS', primary_color: '#1E463A', secondary_color: '#2F6F5E' }
const get = async () => ({ ...DEF, ...((await q("select value from settings where key='general'"))[0]?.value ?? {}) })
const out = v => ({ systemName: v.system_name, institutionalText: v.institutional_text ?? '', logoUrl: v.logo_url ?? null, primaryColor: v.primary_color, secondaryColor: v.secondary_color, loginBgUrl: v.login_bg_url ?? null, faviconUrl: v.favicon_url ?? null })
export const pub = wrap(async (req, res) => res.json(out(await get()))) // público: a tela de login também usa
export const read = wrap(async (req, res) => res.json(out(await get())))
export const update = wrap(async (req, res) => {
  const b = z.object({ systemName: z.string().trim().min(2).max(40), institutionalText: z.string().trim().max(300), logoUrl: uploadUrl.nullable().optional(), loginBgUrl: uploadUrl.nullable().optional(), faviconUrl: uploadUrl.nullable().optional(),
    primaryColor: z.string().regex(HEX, 'Cor principal inválida.'), secondaryColor: z.string().regex(HEX, 'Cor secundária inválida.') }).parse(req.body); const before = await get()
  const after = { ...before, system_name: b.systemName, institutional_text: b.institutionalText, primary_color: b.primaryColor, secondary_color: b.secondaryColor,
    logo_url: b.logoUrl === undefined ? before.logo_url ?? null : b.logoUrl, login_bg_url: b.loginBgUrl === undefined ? before.login_bg_url ?? null : b.loginBgUrl,
    favicon_url: b.faviconUrl === undefined ? before.favicon_url ?? null : b.faviconUrl }; delete after.police_name
  await q("insert into settings(key,value) values('general',$1) on conflict (key) do update set value=excluded.value", [JSON.stringify(after)]); await audit(null, { req, type: 'Configuração', action: 'Alterou configurações gerais', target: 'Configurações Gerais', before, after }); res.json({ ok: true })
})

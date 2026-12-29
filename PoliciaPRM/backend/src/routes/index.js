import { Router } from 'express'; import multer from 'multer'
import { authenticate, requirePermission as P, requireSuper } from '../middlewares/auth.js'; import { authLimiter, loginLimiter, uploadLimiter, previewLimiter } from '../middlewares/security.js'
import * as auth from '../controllers/auth.controller.js'; import * as users from '../controllers/users.controller.js'; import * as ranks from '../controllers/ranks.controller.js'; import * as divs from '../controllers/divisions.controller.js'
import * as ops from '../controllers/operations.controller.js'; import * as reqs from '../controllers/requests.controller.js'; import * as c from '../controllers/content.controller.js'; import * as notif from '../controllers/notifications.controller.js'
import * as sec from '../controllers/security.controller.js'; import * as roles from '../controllers/roles.controller.js'; import * as aud from '../controllers/audit.controller.js'; import * as set from '../controllers/settings.controller.js'
import * as members from '../controllers/members.controller.js'; import * as ls from '../controllers/lessons.controller.js'; import * as leaves from '../controllers/leaves.controller.js'; import { stats } from '../controllers/stats.controller.js'; import { upload } from '../controllers/uploads.controller.js'
import * as finance from '../controllers/finance.controller.js'
import { MAX_UPLOAD_BYTES } from '../services/media.js'
import * as ap from '../controllers/apostilas.controller.js'; import * as ex from '../controllers/exams.controller.js'
const r = Router(); const up = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 2, parts: 3 } })
// ===== Públicas (com limite de tentativas) =====
r.post('/auth/register', authLimiter, auth.register); r.post('/auth/verify-habbo', authLimiter, auth.verify); r.post('/auth/login', loginLimiter, authLimiter, auth.login)
r.post('/auth/forgot', authLimiter, auth.forgot); r.post('/auth/reset', authLimiter, auth.reset); r.post('/auth/logout', auth.logout); r.get('/settings/public', set.pub)
// ===== Daqui para baixo: exige login. Cada rota declara a permissão necessária. =====
r.use(authenticate); const V = P('portal.view')
r.get('/auth/me', auth.me)
r.get('/users/search', V, users.search); r.get('/users', V, users.list); r.get('/users/:nick', V, users.profile); r.put('/users/me/profile-banner', V, users.setProfileBanner)
r.put('/users/:id/divisions', P('divisions.manage'), users.setDivisions); r.put('/users/:id/roles', requireSuper, roles.setUserRoles)
r.get('/rank-categories', P('admin.ranks'), ranks.catList); r.post('/rank-categories', P('admin.ranks'), ranks.catCreate); r.put('/rank-categories/:id', P('admin.ranks'), ranks.catUpdate); r.delete('/rank-categories/:id', P('admin.ranks'), ranks.catRemove)
r.get('/ranks', V, ranks.list); r.post('/ranks', P('admin.ranks'), ranks.create); r.put('/ranks/order', P('admin.ranks'), ranks.reorder); r.put('/ranks/:id', P('admin.ranks'), ranks.update); r.delete('/ranks/:id', P('admin.ranks'), ranks.remove)
r.get('/divisions', V, divs.list); r.get('/division-permissions', P('divisions.manage'), divs.permCatalog); r.get('/divisions/:id/roles', V, divs.listRoles); r.post('/divisions/:id/roles', P('divisions.manage'), divs.createRole); r.put('/divisions/:id/roles/:roleId', P('divisions.manage'), divs.updateRole); r.delete('/divisions/:id/roles/:roleId', P('divisions.manage'), divs.removeRole)
r.put('/divisions/:id/members', V, divs.setMember); r.post('/divisions', P('divisions.manage'), divs.create); r.delete('/divisions/:id', P('divisions.manage'), divs.remove); r.get('/divisions/:slug', V, divs.get); r.put('/divisions/:id', P('divisions.manage'), divs.update)
r.post('/operations/:id/annul', requireSuper, ops.annul); r.get('/operations/:kind', P('operations.view'), ops.list); r.post('/operations/:kind', ops.create) // permissão checada dentro (varia por tipo)
r.get('/requests', P('admin.requests'), reqs.list); r.post('/requests', V, reqs.create); r.post('/requests/:ref/decision', P('admin.requests'), reqs.decide)
r.get('/publications', V, c.pubList); r.get('/publications/:id', V, c.pubGet); r.post('/publications', P('publications.manage'), c.pubCreate); r.put('/publications/:id', P('publications.manage'), c.pubUpdate); r.delete('/publications/:id', P('publications.manage'), c.pubRemove)
r.get('/documents', V, c.docList); r.get('/documents/:id', V, c.docGet); r.post('/documents', P('documents.manage'), c.docCreate); r.put('/documents/:id', P('documents.manage'), c.docUpdate); r.delete('/documents/:id', P('documents.manage'), c.docRemove)
r.post('/content/preview', P('documents.manage', 'scripts.manage'), previewLimiter, c.contentPreview)
r.get('/scripts', P('scripts.view'), c.scrList); r.get('/scripts/:id', P('scripts.view'), c.scrGet); r.post('/scripts', P('scripts.manage'), c.scrCreate); r.put('/scripts/:id', P('scripts.manage'), c.scrUpdate); r.delete('/scripts/:id', P('scripts.manage'), c.scrRemove)
r.get('/leaves', V, leaves.list); r.get('/nick-changes', V, leaves.nickChanges)
r.get('/lessons', V, ls.list); r.post('/lessons', P('admin.lessons'), ls.create); r.put('/lessons/:id', P('admin.lessons'), ls.update); r.delete('/lessons/:id', P('admin.lessons'), ls.remove)
r.get('/lesson-records', V, ls.records); r.post('/lesson-records', P('lessons.register'), ls.register); r.post('/lesson-records/:id/annul', requireSuper, ls.annul)
r.get('/notifications', V, notif.list); r.post('/notifications/read-all', V, notif.readAll); r.post('/notifications/:id/read', V, notif.read)
r.get('/security/alerts', P('admin.security'), sec.alerts); r.get('/security/:id/investigation', P('admin.security'), sec.investigation); r.post('/security/:id/status', P('admin.security'), sec.setStatus)
// Lista de membros do Dashboard (dados privados: IP, datas). Suspender/bloquear/reativar usa a mesma regra da Segurança.
r.get('/members', P('admin.members'), members.list); r.get('/members/:id', P('admin.members'), members.detail); r.post('/members/:id/status', P('admin.members'), sec.setStatus)
r.get('/roles', requireSuper, roles.list); r.get('/roles/permissions', requireSuper, roles.catalog); r.post('/roles', requireSuper, roles.create); r.put('/roles/:id', requireSuper, roles.update); r.delete('/roles/:id', requireSuper, roles.remove)
r.get('/audit', P('admin.audit'), aud.list); r.delete('/audit/:id', requireSuper, aud.remove)
r.get('/settings', P('admin.settings'), set.read); r.put('/settings', P('admin.settings'), set.update)
r.post('/settings/profile-banners', P('admin.settings'), set.addProfileBanner); r.delete('/settings/profile-banners/:id', P('admin.settings'), set.removeProfileBanner)
r.get('/admin/stats', P('admin.dashboard'), stats)
r.get('/finance/summary', P('admin.finance'), finance.summary); r.get('/finance/expenses/export', P('admin.finance'), finance.exportExpenses)
r.get('/finance/expenses', P('admin.finance'), finance.expenses); r.post('/finance/expenses', P('admin.finance'), finance.createExpense)
r.put('/finance/expenses/:id', P('admin.finance'), finance.updateExpense); r.post('/finance/expenses/:id/cancel', P('admin.finance'), finance.cancelExpense)
r.put('/finance/budgets', P('admin.finance'), finance.updateBudgets)
r.put('/divisions/:id/teaching', P('divisions.manage'), divs.teaching)
// Apostila e Avaliações: toda rota exige acesso à página; as de escrita exigem também a permissão da ação (ou "gerenciar").
const A = P('apostila.view'), can = (m, a) => P(`${m}.${a}`, `${m}.manage`)
r.get('/apostilas', A, ap.list); r.get('/apostilas/:id', A, ap.get); r.get('/apostilas/:id/arquivo', A, ap.file)
r.post('/apostilas', A, can('apostila', 'create'), uploadLimiter, ap.pdf, ap.create); r.put('/apostilas/:id', A, can('apostila', 'edit'), uploadLimiter, ap.pdf, ap.update); r.delete('/apostilas/:id', A, can('apostila', 'delete'), ap.remove)
const E = P('avaliacoes.view')
r.get('/avaliacoes', E, ex.list); r.get('/avaliacoes/historico', E, ex.history); r.get('/avaliacoes/tentativas/:id', E, ex.attempt)
r.get('/avaliacoes/:id', E, ex.get); r.get('/avaliacoes/:id/resultados', E, P('avaliacoes.manage'), ex.results); r.post('/avaliacoes/:id/responder', E, ex.answer)
r.post('/avaliacoes', E, can('avaliacoes', 'create'), ex.create); r.put('/avaliacoes/:id', E, can('avaliacoes', 'edit'), ex.update); r.delete('/avaliacoes/:id', E, can('avaliacoes', 'delete'), ex.remove)
r.post('/uploads', P('publications.manage', 'documents.manage', 'scripts.manage', 'divisions.manage', 'admin.settings'), uploadLimiter, up.single('file'), upload)
export default r

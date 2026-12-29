import { Home, FileText, Terminal, Users, Search, UserSearch, TrendingUp, TrendingDown, AlertTriangle, FileSignature, UserX, Ban, Tag, LayoutDashboard,
  Gauge, BookOpen, ClipboardCheck, Inbox, UserCog, ShieldAlert, Layers, KeyRound, ScrollText, Settings, CalendarClock, GraduationCap, Coins } from 'lucide-react'
// Itens com `perm` só aparecem para quem tem a permissão (filtro feito em PortalLayout e AdminLayout).
export const portalNav = [
  { group:'INÍCIO', items:[{ to:'/', label:'Home', icon:Home }] },
  { group:'INSTITUCIONAL', items:[{ to:'/documentos', label:'Documentos', icon:FileText },{ to:'/scripts', label:'Scripts', icon:Terminal, perm:'scripts.view' },{ to:'/apostila', label:'Apostila', icon:BookOpen, perm:'apostila.view' },{ to:'/avaliacoes', label:'Avaliações', icon:ClipboardCheck, perm:'avaliacoes.view' },{ to:'/divisoes', label:'Divisões', icon:Users }] },
  { group:'MILITAR', items:[{ to:'/pesquisar', label:'Pesquisar Militar', icon:Search },{ to:'/militares', label:'Militares', icon:UserSearch },{ to:'/avais', label:'Avais e Trocas de Nick', icon:CalendarClock },{ to:'/aulas', label:'Aulas', icon:GraduationCap },
    { to:'/promocoes', label:'Promoções', icon:TrendingUp, perm:'operations.view' },{ to:'/rebaixamentos', label:'Rebaixamentos', icon:TrendingDown, perm:'operations.view' },{ to:'/advertencias', label:'Advertências', icon:AlertTriangle, perm:'operations.view' },
    { to:'/contratos', label:'Contratos', icon:FileSignature, perm:'operations.view' },{ to:'/demissoes', label:'Demissões', icon:UserX, perm:'operations.view' },{ to:'/lista-negra', label:'Lista Negra', icon:Ban, perm:'operations.view' },{ to:'/vendas-cargos', label:'Vendas de Cargos', icon:Tag, perm:'operations.view' }] },
  { group:'ADMINISTRAÇÃO', items:[{ to:'/admin', label:'Dashboard', icon:LayoutDashboard, perm:'admin.dashboard', ext:true },{ to:'/financeiro', label:'Finanças', icon:Coins, perm:'admin.finance', ext:true }] },
]
export const adminNav = [
  { to:'/admin', label:'Visão Geral', icon:Gauge, perm:'admin.dashboard' },
  { to:'/financeiro', label:'Finanças', icon:Coins, perm:'admin.finance' },
  { to:'/admin/solicitacoes', label:'Solicitações Pendentes', icon:Inbox, perm:'admin.requests' },
  { to:'/admin/membros', label:'Membros', icon:UserCog, perm:'admin.members' },
  { to:'/admin/seguranca', label:'Segurança & Monitoramento', icon:ShieldAlert, perm:'admin.security' },
  { to:'/admin/hierarquia', label:'Hierarquia & Patentes', icon:Layers, perm:'admin.ranks' },
  { to:'/admin/aulas', label:'Aulas', icon:GraduationCap, perm:'admin.lessons' },
  { to:'/admin/cargos', label:'Cargos e Permissões', icon:KeyRound, perm:'admin.roles' },
  { to:'/admin/auditoria', label:'Log de Auditoria', icon:ScrollText, perm:'admin.audit' },
  { to:'/admin/configuracoes', label:'Configurações Gerais', icon:Settings, perm:'admin.settings' },
]

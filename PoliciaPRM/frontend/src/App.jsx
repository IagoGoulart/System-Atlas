import { Routes, Route, Navigate } from 'react-router-dom'
import AuthLayout from './layouts/AuthLayout.jsx'
import PortalLayout from './layouts/PortalLayout.jsx'
import AdminLayout from './layouts/AdminLayout.jsx'
import Login from './pages/auth/Login.jsx'
import Register from './pages/auth/Register.jsx'
import RegisterVerify from './pages/auth/RegisterVerify.jsx'
import ForgotPassword from './pages/auth/ForgotPassword.jsx'
import Pending from './pages/auth/Pending.jsx'
import Home from './pages/portal/Home.jsx'
import Publication from './pages/portal/Publication.jsx'
import PublicationEditor from './pages/portal/PublicationEditor.jsx'
import Documents from './pages/portal/Documents.jsx'
import Scripts from './pages/portal/Scripts.jsx'
import ContentView from './pages/portal/ContentView.jsx'
import ContentEditor from './pages/portal/ContentEditor.jsx'
import Apostila from './pages/portal/Apostila.jsx'
import Avaliacoes from './pages/portal/Avaliacoes.jsx'
import Divisions from './pages/portal/Divisions.jsx'
import DivisionView from './pages/portal/DivisionView.jsx'
import SearchMilitary from './pages/portal/SearchMilitary.jsx'
import Militares from './pages/portal/Militares.jsx'
import Profile from './pages/portal/Profile.jsx'
import Operations from './pages/portal/Operations.jsx'
import NewOperation from './pages/portal/NewOperation.jsx'
import Leaves from './pages/portal/Leaves.jsx'
import Lessons from './pages/portal/Lessons.jsx'
import NewLesson from './pages/portal/NewLesson.jsx'
import LessonsAdmin from './pages/admin/LessonsAdmin.jsx'
import Overview from './pages/admin/Overview.jsx'
import Requests from './pages/admin/Requests.jsx'
import Security from './pages/admin/Security.jsx'
import Ranks from './pages/admin/Ranks.jsx'
import Roles from './pages/admin/Roles.jsx'
import Audit from './pages/admin/Audit.jsx'
import Settings from './pages/admin/Settings.jsx'
import Members from './pages/admin/Members.jsx'
import Finance from './pages/admin/Finance.jsx'
import DesignSystem from './pages/design-system/DesignSystem.jsx'
import { RequireAuth, RequirePermission as RP } from './routes/guards.jsx'
import { ToastProvider } from './components/ui/index.js'
import { OPS } from './config/operations.js'

export default function App() {
  return (
    <ToastProvider>
      <Routes>
        <Route element={<AuthLayout />}>
          <Route path="/login" element={<Login />} />
          <Route path="/cadastro" element={<Register />} />
          <Route path="/cadastro/verificar" element={<RegisterVerify />} />
          <Route path="/cadastro/pendente" element={<Pending />} />
          <Route path="/recuperar" element={<ForgotPassword />} />
        </Route>

        <Route element={<RequireAuth><PortalLayout /></RequireAuth>}>
          <Route index element={<Home />} />
          <Route path="publicacoes/nova" element={<PublicationEditor />} />
          <Route path="publicacoes/:id" element={<Publication />} />
          <Route path="publicacoes/:id/editar" element={<PublicationEditor />} />

          <Route path="documentos" element={<Documents />} />
          <Route path="documentos/novo" element={<ContentEditor key="dn" path="documents" />} />
          <Route path="documentos/:id" element={<ContentView key="dv" path="documents" />} />
          <Route path="documentos/:id/editar" element={<ContentEditor key="de" path="documents" />} />

          <Route path="scripts" element={<RP perm="scripts.view"><Scripts /></RP>} />
          <Route path="scripts/novo" element={<ContentEditor key="sn" path="scripts" />} />
          <Route path="scripts/:id" element={<RP perm="scripts.view"><ContentView key="sv" path="scripts" /></RP>} />
          <Route path="scripts/:id/editar" element={<ContentEditor key="se" path="scripts" />} />

          <Route path="apostila" element={<RP perm="apostila.view"><Apostila /></RP>} />
          <Route path="avaliacoes" element={<RP perm="avaliacoes.view"><Avaliacoes /></RP>} />
          <Route path="divisoes" element={<Divisions />} />
          <Route path="divisoes/:id" element={<DivisionView />} />
          <Route path="pesquisar" element={<SearchMilitary />} />
          <Route path="militares" element={<Militares />} />
          <Route path="militares/:nick" element={<Profile />} />
          <Route path="avais" element={<Leaves />} />
          <Route path="aulas" element={<Lessons />} />
          <Route path="aulas/nova" element={<NewLesson />} />

          {Object.keys(OPS).flatMap(k => [
            <Route key={k} path={k} element={<Operations key={k} kind={k} />} />,
            <Route key={`${k}n`} path={`${k}/nova`} element={<NewOperation key={`${k}n`} kind={k} />} />
          ])}

          <Route path="design-system" element={<DesignSystem />} />
        </Route>

        <Route path="/admin" element={<RequireAuth><AdminLayout /></RequireAuth>}>
          <Route index element={<RP perm="admin.dashboard"><Overview /></RP>} />
          <Route path="solicitacoes" element={<RP perm="admin.requests"><Requests /></RP>} />
          <Route path="membros" element={<RP perm="admin.members"><Members /></RP>} />
          <Route path="seguranca" element={<RP perm="admin.security"><Security /></RP>} />
          <Route path="hierarquia" element={<RP perm="admin.ranks"><Ranks /></RP>} />
          <Route path="aulas" element={<RP perm="admin.lessons"><LessonsAdmin /></RP>} />
          <Route path="financas" element={<Navigate to="/financeiro" replace />} />
          <Route path="cargos" element={<RP perm="admin.roles"><Roles /></RP>} />
          <Route path="auditoria" element={<RP perm="admin.audit"><Audit /></RP>} />
          <Route path="configuracoes" element={<RP perm="admin.settings"><Settings /></RP>} />
        </Route>

        <Route path="/financeiro" element={<RequireAuth><AdminLayout /></RequireAuth>}>
          <Route index element={<RP perm="admin.finance"><Finance /></RP>} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </ToastProvider>
  )
}
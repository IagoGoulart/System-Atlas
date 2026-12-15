# SYSTEM ATLAS

Front-end: React + Vite (`frontend/`). Back-end: Node.js + Express + PostgreSQL (`backend/`).

## Instalação (passo a passo)
1. Instale Node.js 18+ e PostgreSQL 14+.
2. Crie o banco: `createdb atlas` (ou pelo pgAdmin).
3. Rode o arquivo `backend/database/init.sql` nesse banco (cria todas as tabelas e os dados iniciais). Para um banco existente, aplique as migrações pendentes na ordem descrita em "Atualizando um banco já criado".
4. Backend: `cd backend && npm install && cp .env.example .env`. Preencha `DATABASE_URL` e `JWT_SECRET` (mínimo 32 caracteres; o `.env.example` mostra como gerar).
5. Crie o primeiro administrador: `ADMIN_NICK=SeuNick ADMIN_PASSWORD='SuaSenha123' npm run create-admin`.
6. Inicie: `npm run dev` (API em http://localhost:3333).
7. Frontend: `cd frontend && npm install && npm run dev` (site em http://localhost:5173).

## Segurança já implementada no backend
- Senhas com bcrypt (custo 12); nunca em texto. Login com mensagem genérica e tempo de resposta igualado (não revela se o nick existe).
- Sessão em cookie `httpOnly` + `SameSite=Strict` + `Secure` em produção (o JavaScript do site não enxerga o token). Suspender, demitir ou trocar a senha derruba as sessões na hora (`token_version`).
- Bloqueio de conta após 5 senhas erradas (15 min) e limite de requisições por IP (geral e nas rotas de autenticação).
- Proteção CSRF: checagem de `Origin` em toda requisição que altera dados, CORS fechado no endereço do front.
- Cabeçalhos de segurança (helmet), corpo limitado, erros internos nunca vazam ao cliente.
- 100% das consultas ao banco com parâmetros (sem SQL injection). Validação de todas as entradas com zod.
- HTML dos editores é higienizado no servidor (sem XSS). Upload só de imagem (confere o conteúdo, não o nome), máx. 3 MB, nome aleatório, servido com `nosniff`.
- Permissões por cargo (união de todos os cargos), checadas no servidor em cada rota (`backend/src/routes/index.js` é o mapa de quem pode o quê). Regras de hierarquia nas operações (ninguém age em si mesmo nem em patente igual/superior).
- Código de verificação aleatório, validade de 15 min, 5 tentativas, uso único. Recuperação de senha com token de uso único.
- Log de auditoria que o banco impede de alterar (só a Administração Máxima apaga, e a exclusão também é registrada).

## Antes de publicar na internet
- Use HTTPS e `NODE_ENV=production`. Em produção, configure o mesmo segredo aleatório de 32 bytes (64 caracteres hexadecimais) como `ATLAS_PROXY_SECRET` na Vercel e no Render. As chamadas `/api/*` passam pela função proxy da Vercel, que assina o IP de origem; o backend rejeita chamadas à API sem uma assinatura válida e não confia em `X-Forwarded-For`.
- No banco, use o usuário limitado do bloco opcional no final de `init.sql`.
- Faça backup do banco e mantenha as dependências atualizadas (`npm audit`).

## Status
Todas as telas usam a API e o banco. Não há mais dados de exemplo. A página `/design-system` é só uma referência visual.

## Onde ficam os arquivos enviados
As imagens (publicações, divisões, logotipo, editor de texto) ficam na pasta `backend/uploads` (configurável em `UPLOAD_DIR`), e não no banco. Inclua essa pasta nos backups e, em hospedagem, use um disco persistente.

## Perfis de militares (com ou sem conta)
Promoção, advertência e inclusão na lista negra para alguém que **ainda não tem conta** criam automaticamente um **perfil** (status `sem_conta`, "Não cadastrado"), ligado ao **ID do Habbo** (não ao nick). O perfil aparece na lista de Militares e guarda o histórico.
- Duplicidade: o mesmo ID do Habbo nunca gera dois perfis (índices únicos + `ON CONFLICT`). Quem trocou de nick é reconhecido pelo ID. Se o nick não existir no Habbo, nada é criado.
- Rebaixamento e demissão **não** criam perfil. Contratos seguem como antes (e também aceitam quem já tem perfil sem conta).
- Cadastro: ao se cadastrar, a conta é **vinculada ao perfil existente** (mesmo registro, histórico e patente preservados). O fluxo de segurança não muda: confirmar a missão no Habbo e aprovação em Solicitações. Quem entra com perfil já existente mantém a patente que tinha.
- Perfil sem conta nunca entra no sistema, não recebe cargos administrativos nem entra em divisões. Recusa de cadastro devolve o perfil a "Não cadastrado" (espera de 7 dias para pedir de novo).
- Lista de Militares: filtros Ativos (padrão), Todos, Não cadastrados e Desativados (desligados e bloqueados; só para quem tem acesso às operações de RH).
- Aulas têm a opção "Exige cadastro no System Atlas": o registro de presença recusa alunos sem conta.
- Bancos existentes: rode `backend/database/migration-011-perfis-sem-conta.sql`. Registros antigos de lista negra/contrato sem perfil não são convertidos automaticamente.

## Quem pode o quê (padrão do `init.sql`)
- Administração Máxima: tudo, e é a única que anula operações, mexe em cargos e exclui registros de auditoria.
- Recursos Humanos: operações (promover, rebaixar, advertir, contratar, vendas), Dashboard (Visão Geral e Solicitações), documentos e scripts.
- Corregedoria: operações, Dashboard (Visão Geral, Segurança e Auditoria).
- Marketing: publicações e documentos.
Tudo isso pode ser ajustado em Dashboard > Cargos e Permissões. Quem dá o cargo a um militar é a Administração Máxima, no mesmo lugar.

## Divisões, cargos e permissões
- Cada divisão tem os cargos Líder, Vice-líder e Integrante (e os que você criar só para ela). Em Divisões > Gerenciar, a administração define o que cada cargo pode fazer **dentro daquela divisão**. Quem entra na divisão recebe as permissões do cargo automaticamente e perde ao sair.
- Por padrão, Líder e Vice-líder gerenciam os membros da própria divisão (adicionar, remover, trocar o cargo). Só a administração altera o Líder, o Vice-líder, a imagem e as permissões, e cria ou exclui divisões.
- Em Dashboard > Cargos e Permissões ficam só os cargos globais (como Administração Máxima, RH, Corregedoria, Marketing).

## Aulas
- Dashboard > Aulas: a administração cria as aulas e escolhe **quais divisões** as ministram.
- Portal > Aulas: quem tem a permissão "Registrar aulas" (por cargo global ou por cargo na divisão) **e é de uma divisão responsável pela aula** registra: aula, data e hora, alunos (pelo menos um) e observação. A lista mostra o aluno em destaque e, embaixo, quem ministrou; a aula também aparece no histórico do perfil de cada aluno. O System não avalia aulas. Só a Administração Máxima anula.
- Cada script pertence a uma aula. Quem tem "Ver scripts" lê, e quem tem "Criar, editar e excluir scripts" cria.

## Avais e trocas de nick
Portal > Avais e Trocas de Nick lista quem está em aval (a partir da aprovação, pelos dias pedidos), os avais encerrados e as trocas de nick. O motivo do aval só aparece para quem pode ver operações. O perfil mostra "Em aval até ...".

## Aparência
Dashboard > Configurações: nome do System (vale como nome da corporação), logotipo, cor principal e secundária (com aviso de contraste) e a imagem de fundo do painel das telas de login, cadastro e recuperação de senha e o **favicon** (ícone da aba do navegador; sem ele vale o logotipo, e sem logotipo a letra inicial do nome). Com logotipo, o quadrado colorido com a letra some e só a imagem aparece. As cores de significado (verde, vermelho, âmbar e azul) são fixas.

## Contratos e patente de entrada
Quem é contratado (Militar > Contratos) entra com a **patente do contrato**, e não com a patente inicial. O sistema reconhece a pessoa pelo identificador do Habbo (não pelo nick). A pessoa continua passando por Dashboard > Solicitações, onde o pedido aparece com o selo "Contratado como X". Contrato anulado não vale. Só vale um contrato ativo por pessoa. Quem já se cadastrou e está pendente ainda pode ser contratado. O histórico do perfil mostra "Contratado como X".

## Categorias de patente
Dashboard > Hierarquia e Patentes > **Gerenciar categorias**: criar, renomear e excluir. Renomear atualiza as patentes sozinho. Categoria com patentes não pode ser excluída.

## Membros (Dashboard)
Dashboard > **Membros**: todos os ativos, suspensos, bloqueados e desligados, com dados privados (IP, datas, quem aprovou, último acesso, VPN, IP compartilhado) e as ações Suspender, Bloquear e Reativar (motivo obrigatório e confirmação digitando o nick). Exige a permissão **"Dashboard: membros"**, que só a Administração Máxima tem por padrão; libere a outros cargos em Cargos e Permissões. Desligado só pode ser consultado (a demissão é tratada em Demissões).

## Finanças (Dashboard)
Registre cada verba/compra uma vez, com comprador (nick Habbo), motivo, data, valor em reais e câmbios comprados ou depositados no baú. O painel compara períodos, mostra totais gerais e por comprador, aceita limites mensais opcionais por motivo e permite exportar CSV. Correções e cancelamentos exigem justificativa e ficam auditados. Não é necessário lançar pagamentos por membro: o baú controla o saldo e faz a distribuição automática. A permissão **"Dashboard: financeiro"** pode ser concedida por cargo em Cargos e Permissões. A conexão opcional com uma programação do Habbo depende da definição da API que ela disponibilizar.

## Imagens nos textos
Em documentos, scripts e publicações, clique numa imagem dentro do editor para colocá-la ao lado do texto (esquerda ou direita), centralizar ou mudar o tamanho.

## Atualizando um banco já criado
Rode, nesta ordem, as migrações pendentes: `migration-002-completa.sql`, `migration-003-aulas-por-divisao.sql`, `migration-004-categorias-favicon-membros.sql`, `migration-005-retencao-ips.sql`, `migration-006-finances.sql`, `migration-007-finance-expenses.sql` e `migration-008-finance-insights.sql`. As migrações 002–008 podem ser repetidas sem estragar os dados.

## IPs e retenção
Os logs de login (`access_logs`) e o último IP de login ficam limitados aos últimos 90 dias; a API faz a limpeza ao iniciar e diariamente. O `audit_log` não é apagado automaticamente. Alertas de IP compartilhado comparam logins bem-sucedidos nos últimos 30 dias e são apenas indícios, não prova de contas da mesma pessoa. Status de VPN/proxy sem consulta concluída é exibido como "Não verificado".

## Segurança em produção
Veja `deploy/SERVIDOR-LINUX.md` (checklist do servidor) e `deploy/nginx.conf.example`. O backend já tem um escudo contra varreduras (variável `SHIELD`): em produção ele bloqueia por 30 minutos quem procura `.env`, `.git`, `wp-login.php`, usa `../`, injeção na URL ou ferramentas como sqlmap e nikto. Para testar o próprio site com essas ferramentas, use `SHIELD=off` só durante o teste.

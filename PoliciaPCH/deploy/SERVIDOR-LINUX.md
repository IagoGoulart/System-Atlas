# Checklist do servidor Linux (Ubuntu/Debian)

O código já tem defesas, mas o servidor é a primeira porta que um invasor testa. Faça tudo abaixo antes de abrir o site.

## 1. Acesso ao servidor
- Entre só por **chave SSH**. Em `/etc/ssh/sshd_config`: `PasswordAuthentication no`, `PermitRootLogin no`. Reinicie o sshd.
- Instale o **fail2ban** (`apt install fail2ban`) e ative as prisões `sshd` e `nginx-botsearch`/`nginx-http-auth`. Ele bloqueia no firewall quem insiste em errar.
- Crie um usuário comum para rodar o sistema (nada de root).

## 2. Firewall (só o necessário)
```
ufw default deny incoming && ufw default allow outgoing
ufw allow 22/tcp && ufw allow 80/tcp && ufw allow 443/tcp
ufw enable
```
A porta 3333 (API) e a 5432 (Postgres) **não** podem ficar abertas para a internet.

## 3. PostgreSQL
- Em `postgresql.conf`: `listen_addresses = 'localhost'`.
- Use o usuário limitado `atlas_app` (bloco opcional do `init.sql`), nunca o `postgres`, no `DATABASE_URL`.
- Senha forte e backup diário (`pg_dump`) guardado FORA do servidor. Teste a restauração.

## 4. Rodar a API
- Como usuário comum, com **systemd** e proteções: `NoNewPrivileges=true`, `ProtectSystem=strict`, `ProtectHome=true`, `PrivateTmp=true`, `ReadWritePaths=/caminho/atlas/backend/uploads`.
- `chmod 600 backend/.env` e dono = o usuário comum. Nunca versione o `.env`.
- `.env` de produção: `NODE_ENV=production`, `FRONTEND_URL=https://SEU_DOMINIO` e um `JWT_SECRET` novo e forte. Para usar a API pelo proxy de produção da Vercel, configure também `ATLAS_PROXY_SECRET` (64 caracteres hexadecimais aleatórios) tanto no Render quanto na Vercel. A API não confia em `X-Forwarded-For`; chamadas `/api/*` sem assinatura válida são recusadas.

## 5. Nginx + HTTPS
- Use `deploy/nginx.conf.example` e emita o certificado com `certbot --nginx`.
- Sirva o front pela pasta `dist` (`npm run build`), nunca com `npm run dev`.

## 6. Manutenção
- `apt install unattended-upgrades` (atualizações de segurança automáticas).
- `npm audit` nas duas pastas todo mês.
- Veja os registros: `journalctl -u atlas` (procure linhas com "evento":"shield") e `/var/log/nginx/access.log`.
- Se for testar o próprio site com ferramentas de ataque (OWASP ZAP, sqlmap), ponha `SHIELD=off` no `.env` só durante o teste.

## O que o código já faz sozinho
Bloqueia por 30 minutos quem varre o site (procura `.env`, `.git`, `wp-login.php`, `phpmyadmin`, `../`, injeção na URL, ferramentas como sqlmap/nikto/ffuf), limita login e requisições, corta conexões lentas, responde 404 padrão sem revelar tecnologia e nunca mostra erros internos.

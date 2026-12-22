// Cria o PRIMEIRO administrador (sem ele ninguém consegue aprovar cadastros).
// Uso:  ADMIN_NICK=SeuNick ADMIN_PASSWORD='SuaSenha123' npm run create-admin
import bcrypt from "bcryptjs";
import { pool, tx } from "../src/config/database.js";
import { getHabboUser, NICK_RE } from "../src/utils/habbo.js";
const nick = process.env.ADMIN_NICK;
const pw = process.env.ADMIN_PASSWORD;
if (!nick || !NICK_RE.test(nick) || !pw || pw.length < 8) {
  console.error("Informe ADMIN_NICK e ADMIN_PASSWORD (mínimo 8 caracteres).");
  process.exit(1);
}
const habbo = await getHabboUser(nick);
const habboId = habbo?.uniqueId ?? process.env.ADMIN_HABBO_ID;
if (!habboId) {
  console.error(
    'Não consegui consultar o Habbo. Informe também ADMIN_HABBO_ID (o "uniqueId" do seu perfil).',
  );
  process.exit(1);
}
const hash = await bcrypt.hash(pw, 12);
await tx(async (c) => {
  const {
    rows: [rk],
  } = await c.query("select id from ranks order by sort_order desc limit 1");
  const {
    rows: [role],
  } = await c.query("select id from roles where is_super limit 1");
  const {
    rows: [u],
  } = await c.query(
    "insert into users(nick,habbo_unique_id,password_hash,status,rank_id,joined_at,approved_at,habbo_verified_at) values($1,$2,$3,'ativo',$4,current_date,now(),now()) returning id",
    [habbo?.name ?? nick, habboId, hash, rk.id],
  );
  await c.query("insert into user_roles(user_id,role_id) values($1,$2)", [
    u.id,
    role.id,
  ]);
});
console.log("Administrador criado. Já pode entrar no sistema.");
await pool.end();

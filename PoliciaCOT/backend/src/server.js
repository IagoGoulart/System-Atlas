import { env } from "./config/env.js";
import { pool } from "./config/database.js";
import { createApp } from "./app.js";
import { media, cloudinaryDriver } from "./services/media.js";
const app = createApp();
const server = app.listen(env.PORT, () =>
  console.log(`API SYSTEM ATLAS na porta ${env.PORT}`),
);
server.headersTimeout = 15000;
server.requestTimeout = 30000;
server.keepAliveTimeout = 5000;
server.maxHeadersCount = 50; // corta conexões lentas (ataque slowloris)
if (!env.VPN_CHECK_URL)
  console.info(
    "VPN_CHECK_URL não configurada; status de VPN/proxy ficará como não verificado.",
  );
const purgeExpiredAccessLogs = async () => {
  try {
    const { rowCount: deletedLogs } = await pool.query(
      "delete from access_logs where created_at < now() - interval '90 days'",
    );
    const { rowCount: clearedLastLoginIps } = await pool.query(
      "update users set last_login_ip=null where last_login_ip is not null and last_login_at < now() - interval '90 days'",
    );
    if (deletedLogs || clearedLastLoginIps)
      console.info(
        JSON.stringify({
          event: "access_log_retention",
          deletedLogs,
          clearedLastLoginIps,
        }),
      );
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "access_log_retention_failed",
        message: error.message,
      }),
    );
  }
};
void purgeExpiredAccessLogs();
const accessLogRetentionTimer = setInterval(
  () => {
    void purgeExpiredAccessLogs();
  },
  24 * 60 * 60 * 1000,
);
accessLogRetentionTimer.unref();
// Cloudinary: refaz as exclusões que falharam (fila no banco) e, se MEDIA_ORPHAN_SWEEP=on, remove uploads abandonados há mais de 48h.
const mediaMaintenance = async () => {
  if (!media.enabled) return;
  try {
    const retried = await media.retryQueue();
    const swept =
      env.MEDIA_ORPHAN_SWEEP === "on" ? await media.sweepOrphans() : null;
    if (retried.pending || swept?.checked)
      console.info(
        JSON.stringify({ event: "media_maintenance", retried, swept }),
      );
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "media_maintenance_failed",
        message: error.message,
      }),
    );
  }
};
setTimeout(() => {
  void mediaMaintenance();
}, 60e3).unref();
const mediaMaintenanceTimer = setInterval(
  () => {
    void mediaMaintenance();
  },
  6 * 60 * 60 * 1000,
);
mediaMaintenanceTimer.unref();
if (media.enabled) void cloudinaryDriver?.warm?.(); // carrega o SDK do Cloudinary no boot (o primeiro upload não paga o import)
const stop = () => {
  clearInterval(accessLogRetentionTimer);
  clearInterval(mediaMaintenanceTimer);
  server.close(() => pool.end().then(() => process.exit(0)));
};
process.on("SIGTERM", stop);
process.on("SIGINT", stop);

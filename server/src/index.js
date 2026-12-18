import cors from "cors";
import express from "express";
import helmet from "helmet";
import { config } from "./config.js";
import { purgeShares } from "./purgeShares.js";
import { mountRoutes } from "./routes.js";

const app = express();
app.set("trust proxy", 1);
app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: "cross-origin" } }));

const allowlist = new Set([...config.corsOrigins, config.adminOrigin]);
app.use(
  cors({
    origin(origin, cb) {
      if (!origin || allowlist.has(origin)) return cb(null, true);
      return cb(new Error("Origin not allowed"));
    },
    credentials: true,
  }),
);

app.use((req, res, next) => {
  if (req.originalUrl.startsWith("/v1/billing/webhook")) {
    return express.raw({ type: "application/json" })(req, res, next);
  }
  return express.json({ limit: "32kb" })(req, res, next);
});

mountRoutes(app);

const purge = () => {
  purgeShares().then(
    (removed) => {
      if (removed > 0) console.log(`purged ${removed} share blob${removed === 1 ? "" : "s"}`);
    },
    (err) => console.error("share purge skipped", err instanceof Error ? err.message : err),
  );
};
setInterval(purge, 60 * 60 * 1000);
setTimeout(purge, 15_000);

app.use((err, _req, res, _next) => {
  if (err?.message === "Origin not allowed") {
    res.status(403).json({ error: err.message });
    return;
  }
  console.error(err);
  res.status(500).json({ error: "Server error" });
});

app.listen(config.port, () => {
  console.log(`drawLapse API on :${config.port}`);
});

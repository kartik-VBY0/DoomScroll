const crypto = require("crypto");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const compression = require("compression");
const cookieParser = require("cookie-parser");
const pinoHttp = require("pino-http");

const env = require("./config/env");
const db = require("./config/db");
const { getRedis } = require("./config/redis");
const { logger } = require("./utils/logger");
const { globalLimiter } = require("./middleware/rateLimit.middleware");
const errorMiddleware = require("./middleware/error.middleware");

const authRoutes = require("./routes/auth.routes");
const videoRoutes = require("./routes/video.routes");
const userRoutes = require("./routes/user.routes");
const commentRoutes = require("./routes/comment.routes");
const discoveryRoutes = require("./routes/discovery.routes");

const app = express();

app.disable("x-powered-by");
app.set("trust proxy", env.TRUST_PROXY);

app.use(
  pinoHttp({
    logger,
    genReqId: (req, res) => {
      const id = req.headers["x-request-id"] || crypto.randomUUID();
      res.setHeader("X-Request-Id", id);
      return id;
    },
    autoLogging: { ignore: (req) => req.url === "/health" },
    serializers: {
      req: (req) => ({ id: req.id, method: req.method, url: req.url }),
      res: (res) => ({ statusCode: res.statusCode }),
    },
    customLogLevel: (req, res, err) => (err || res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info"),
  })
);
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(cors({ origin: env.FRONTEND_ORIGIN.split(",").map((o) => o.trim()), credentials: true }));
app.use(compression());
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());

app.get("/health", (req, res) => res.json({ status: "ok" }));
app.get("/ready", async (req, res) => {
  const checks = { db: false, redis: getRedis() ? false : "disabled" };
  try {
    await db.query("SELECT 1");
    checks.db = true;
  } catch {
    /* reported below */
  }
  if (getRedis()) {
    checks.redis = await getRedis().ping().then(() => true, () => false);
  }
  const ok = checks.db && checks.redis !== false;
  res.status(ok ? 200 : 503).json({ status: ok ? "ok" : "degraded", checks });
});

app.use("/api", globalLimiter);
app.use("/api/auth", authRoutes);
app.use("/api/videos", videoRoutes);
app.use("/api/users", userRoutes);
app.use("/api/comments", commentRoutes);
app.use("/api", discoveryRoutes);

app.use("/api", (req, res) => res.status(404).json({ message: "Not found" }));
app.use(errorMiddleware);

module.exports = app;

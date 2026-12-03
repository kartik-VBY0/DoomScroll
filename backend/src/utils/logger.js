const pino = require("pino");

const level = process.env.LOG_LEVEL || "info";
const pretty = process.env.NODE_ENV !== "production";

let transport;
if (pretty) {
  try {
    require.resolve("pino-pretty");
    transport = { target: "pino-pretty", options: { colorize: true, translateTime: "SYS:HH:MM:ss" } };
  } catch {
    transport = undefined;
  }
}

const logger = pino({
  level,
  transport,
  redact: ["req.headers.authorization", "req.headers.cookie", "res.headers['set-cookie']"],
});

module.exports = { logger };

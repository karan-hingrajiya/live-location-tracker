import express from "express";
import cookieParser from "cookie-parser";
import path from "node:path";
import { fileURLToPath } from "node:url";
import authRouter from "./module/auth/auth.route.js";
import ApiError from "./common/utils/api-error.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();

app.use(express.json());
app.use(cookieParser());
app.use(express.static(path.join(__dirname, "public")));

// API routes
app.use("/api/auth", authRouter);

app.get("/health", (req, res) => res.json({ healthy: true, ts: new Date() }));

// Serve SPA for all non-API routes
app.get(/.*/, (req, res) => {
  if (req.path.startsWith("/api")) {
    throw ApiError.notFound(`${req.originalUrl} not found`);
  }
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// Global error handler
app.use((err, req, res, next) => {
  const status  = err.statusCode || 500;
  const message = err.message    || "Internal Server Error";
  res.status(status).json({ status: false, message });
});

export default app;

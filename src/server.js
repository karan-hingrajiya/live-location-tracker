import "dotenv/config";
import http from "node:http";
import app from "./app.js";
import { connectDB } from "./common/config/db.js";
import initDB from "./common/config/db/init.js";
import { initSocket } from "./socket/index.js";

const PORT = process.env.PORT || 8000;

const start = async () => {
  await connectDB();
  await initDB();

  const httpServer = http.createServer(app);
  initSocket(httpServer);

  httpServer.listen(PORT, () => {
    console.log(`\nServer running at http://localhost:${PORT}`);
    console.log(`   Mode: ${process.env.NODE_env || "development"}\n`);
  });
};

start().catch((err) => {
  console.error("Startup error:", err);
  process.exit(1);
});

import { Server } from "socket.io";
import { verifyAccessToken } from "../common/utils/jwt.utils.js";
import { kafkaClient } from "../kafka/client.js";
import { handleLocationUpdate, handleDisconnect } from "./handlers.js";

// Track connected users: userId -> { socketId, userName, latitude, longitude }
export const connectedUsers = new Map();

const TOPIC = process.env.KAFKA_TOPIC || "location-updates";

export const initSocket = (httpServer) => {
  const io = new Server(httpServer, {
    cors: { origin: "*" },
  });

  // ── JWT Auth Middleware ──────────────────────────────────────────────────────
  // Client must pass token in handshake: io({ auth: { token: "Bearer <jwt>" } })
  io.use((socket, next) => {
    try {
      const raw = socket.handshake.auth?.token || socket.handshake.headers?.authorization || "";
      const token = raw.startsWith("Bearer ") ? raw.slice(7) : raw;
      if (!token) return next(new Error("Authentication token missing"));

      const decoded = verifyAccessToken(token);
      socket.userId   = decoded.id.toString();
      socket.userName = decoded.name || "Unknown";
      socket.userRole = decoded.role || "user";
      next();
    } catch {
      next(new Error("Invalid or expired token"));
    }
  });

  // ── Kafka Consumer (socket broadcaster) ─────────────────────────────────────
  // Separate consumer group from DB processor so both get every message
  setupKafkaConsumer(io);

  // ── Connection handler ───────────────────────────────────────────────────────
  io.on("connection", (socket) => {
    const { userId, userName } = socket;
    console.log(`[Socket] Connected: ${userName} (${userId}) — socket ${socket.id}`);

    // Register user as online
    connectedUsers.set(userId, {
      socketId: socket.id,
      userName,
      latitude: null,
      longitude: null,
      lastSeen: Date.now(),
    });

    // Send the new user the current map state (all online users with a position)
    const onlineSnapshot = [];
    for (const [uid, info] of connectedUsers) {
      if (uid !== userId && info.latitude !== null) {
        onlineSnapshot.push({ userId: uid, userName: info.userName, latitude: info.latitude, longitude: info.longitude });
      }
    }
    socket.emit("server:online:snapshot", onlineSnapshot);

    // ── Location update from client ────────────────────────────────────────────
    socket.on("client:location:update", (data) => handleLocationUpdate(socket, data));

    // ── Disconnect ─────────────────────────────────────────────────────────────
    socket.on("disconnect", () => handleDisconnect(socket, io));
  });

  return io;
};

// ── Kafka consumer — receives location events and broadcasts to all sockets ───
const setupKafkaConsumer = async (io) => {
  const PORT = process.env.PORT || 8000;
  const consumer = kafkaClient.consumer({ groupId: `socket-broadcaster-${PORT}` });

  await consumer.connect();
  await consumer.subscribe({ topics: [TOPIC], fromBeginning: false });

  consumer.run({
    eachMessage: async ({ message, heartbeat }) => {
      try {
        const data = JSON.parse(message.value.toString());

        // Update our in-memory map
        if (connectedUsers.has(data.userId)) {
          const info = connectedUsers.get(data.userId);
          info.latitude  = data.latitude;
          info.longitude = data.longitude;
          info.lastSeen  = Date.now();
        }

        // Broadcast to every connected socket
        io.emit("server:location:update", {
          userId:    data.userId,
          userName:  data.userName,
          latitude:  data.latitude,
          longitude: data.longitude,
          timestamp: data.timestamp,
        });

        await heartbeat();
      } catch (err) {
        console.error("[Socket Kafka Consumer] Error:", err.message);
      }
    },
  });

  console.log("Socket Kafka consumer running");
};

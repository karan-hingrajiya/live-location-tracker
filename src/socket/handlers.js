import { publishLocation } from "../kafka/producer.js";
import { connectedUsers } from "./index.js";

// ── Validate incoming location ─────────────────────────────────────────────────
const isValidLocation = (lat, lng) =>
  typeof lat === "number" &&
  typeof lng === "number" &&
  lat >= -90 && lat <= 90 &&
  lng >= -180 && lng <= 180;

// ── Handle location update event ──────────────────────────────────────────────
export const handleLocationUpdate = async (socket, data) => {
  const { latitude, longitude } = data || {};

  // Validate
  if (!isValidLocation(latitude, longitude)) {
    socket.emit("server:error", { message: "Invalid location data" });
    return;
  }

  const payload = {
    userId:    socket.userId,
    userName:  socket.userName,
    latitude,
    longitude,
    timestamp: new Date().toISOString(),
  };

  console.log(`[Location] ${socket.userName}: ${latitude.toFixed(4)}, ${longitude.toFixed(4)}`);

  try {
    // Push to Kafka — the consumer will broadcast it
    await publishLocation(payload);
  } catch (err) {
    console.error("[Kafka Producer] Failed to publish:", err.message);
    socket.emit("server:error", { message: "Failed to publish location" });
  }
};

// ── Handle disconnect ─────────────────────────────────────────────────────────
export const handleDisconnect = (socket, io) => {
  const { userId, userName } = socket;
  console.log(`[Socket] Disconnected: ${userName} (${userId})`);

  connectedUsers.delete(userId);

  // Tell everyone to remove this user's marker from the map
  io.emit("server:user:left", { userId });
};

/**
 * DATABASE PROCESSOR — runs as a SEPARATE process
 *
 * This is a standalone Kafka consumer in its own consumer group ("database-processor").
 * Because it has a different group ID from the socket broadcaster, Kafka delivers
 * EVERY location-update message to BOTH consumers independently.
 *
 * Why a separate process?
 *   Writing to DB on every socket event would mean:
 *   - A DB write on EVERY GPS ping from EVERY user (could be thousands/sec)
 *   - If DB is slow or goes down, your socket server breaks too
 *   - No way to scale DB writes independently of real-time layer
 *
 *   With Kafka as the buffer:
 *   - Socket server stays fast — just publish to Kafka and move on
 *   - This processor can batch writes, retry independently, scale separately
 *   - If DB goes down, Kafka retains events — no data loss
 *
 * Run this with: npm run db:processor
 */

import "dotenv/config";
import { kafkaClient } from "./src/kafka/client.js";
import { connectDB, getCollection } from "./src/common/config/db.js";

const TOPIC = process.env.KAFKA_TOPIC || "location-updates";

// Batch config — accumulate events and write in bulk every N seconds
// instead of one DB write per message (much more efficient)
const BATCH_INTERVAL_MS = 5000;  // flush every 5 seconds
const locationBatch = [];

const flushBatch = async () => {
  if (locationBatch.length === 0) return;

  const toWrite = locationBatch.splice(0); // drain the array
  try {
    const col = getCollection("location_history");
    await col.insertMany(toWrite);
    console.log(`[DB Processor] Wrote ${toWrite.length} location records to MongoDB`);
  } catch (err) {
    console.error("[DB Processor] MongoDB write failed:", err.message);
    // In production you'd push back to Kafka or a dead-letter queue
  }
};

async function init() {
  console.log("[DB Processor] Starting...");

  await connectDB();
  console.log("[DB Processor] MongoDB connected");

  const consumer = kafkaClient.consumer({ groupId: "database-processor" });
  await consumer.connect();
  await consumer.subscribe({ topics: [TOPIC], fromBeginning: false });

  // Flush batch on a timer
  setInterval(flushBatch, BATCH_INTERVAL_MS);

  consumer.run({
    eachMessage: async ({ message, heartbeat }) => {
      try {
        const data = JSON.parse(message.value.toString());

        // Accumulate into batch — NOT a direct DB write per event
        locationBatch.push({
          userId:    data.userId,
          userName:  data.userName,
          latitude:  data.latitude,
          longitude: data.longitude,
          timestamp: new Date(data.timestamp),
          recordedAt: new Date(),
        });

        console.log(`[DB Processor] Queued: ${data.userName} @ ${data.latitude.toFixed(4)}, ${data.longitude.toFixed(4)} (batch size: ${locationBatch.length})`);

        await heartbeat();
      } catch (err) {
        console.error("[DB Processor] Message error:", err.message);
      }
    },
  });

  console.log("[DB Processor] Listening for location events on topic:", TOPIC);
}

init().catch((err) => {
  console.error("[DB Processor] Fatal error:", err);
  process.exit(1);
});

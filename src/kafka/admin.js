import "dotenv/config";
import { kafkaClient } from "./client.js";

const TOPIC = process.env.KAFKA_TOPIC || "location-updates";

async function setup() {
  const admin = kafkaClient.admin();
  console.log("Kafka admin connecting...");
  await admin.connect();
  console.log("Kafka admin connected");

  const existing = await admin.listTopics();
  if (existing.includes(TOPIC)) {
    console.log(`Topic "${TOPIC}" already exists — skipping creation`);
  } else {
    await admin.createTopics({
      topics: [{ topic: TOPIC, numPartitions: 2, replicationFactor: 1 }],
    });
    console.log(`Topic "${TOPIC}" created with 2 partitions`);
  }

  await admin.disconnect();
  console.log("Kafka admin done");
}

setup().catch((err) => {
  console.error("Kafka admin error:", err);
  process.exit(1);
});

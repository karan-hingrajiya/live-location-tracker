import { kafkaClient } from "./client.js";

let producer = null;

export const getProducer = async () => {
  if (producer) return producer;
  producer = kafkaClient.producer();
  await producer.connect();
  console.log("Kafka producer connected");
  return producer;
};

const TOPIC = process.env.KAFKA_TOPIC || "location-updates";

/**
 * Publish a location update event to Kafka.
 * @param {{ userId, userName, latitude, longitude, timestamp }} payload
 */
export const publishLocation = async (payload) => {
  const p = await getProducer();
  await p.send({
    topic: TOPIC,
    messages: [
      {
        // Keying by userId ensures all events for a user go to the same partition
        // This gives ordering guarantees per user
        key: payload.userId,
        value: JSON.stringify(payload),
      },
    ],
  });
};

import "dotenv/config";
import { Kafka } from "kafkajs";

const brokers = [process.env.KAFKA_BROKER || "localhost:9092"];

const saslConfig = process.env.KAFKA_USERNAME ? {
  sasl: {
    mechanism: "scram-sha-256",
    username: process.env.KAFKA_USERNAME,
    password: process.env.KAFKA_PASSWORD,
  },
  ssl: true,
} : {};

export const kafkaClient = new Kafka({
  clientId: process.env.KAFKA_CLIENT_ID || "live-location-tracker",
  brokers,
  ...saslConfig,
  //its for localhost but continue to deploy on render we need extra code
});

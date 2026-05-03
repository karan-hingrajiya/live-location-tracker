import "dotenv/config";
import { MongoClient } from "mongodb";

const uri = process.env.db_connection;
const dbName = process.env.DB_NAME || "live_location_tracker";

if (!uri) throw new Error("db_connection env variable is missing!");

const client = new MongoClient(uri);
let dbInstance = null;

export const connectDB = async () => {
  if (dbInstance) return dbInstance;
  await client.connect();
  dbInstance = client.db(dbName);
  console.log(`MongoDB connected to "${dbName}"`);
  return dbInstance;
};

export const getDB = () => {
  if (!dbInstance) throw new Error("DB not connected. Call connectDB() first.");
  return dbInstance;
};

export const getCollection = (name) => getDB().collection(name);

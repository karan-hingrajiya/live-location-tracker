import { getDB } from "../db.js";

const initDB = async () => {
  const db = getDB();

  // Users collection
  const existingUsers = await db.listCollections({ name: "users" }).toArray();
  if (existingUsers.length === 0) {
    await db.createCollection("users", {
      validator: {
        $jsonSchema: {
          bsonType: "object",
          required: ["name", "email", "password"],
          properties: {
            name: { bsonType: "string", minLength: 2 },
            email: { bsonType: "string" },
            password: { bsonType: "string" },
            role: { enum: ["user", "admin"] },
            refreshToken: { bsonType: ["string", "null"] },
            createdAt: { bsonType: "date" },
          },
        },
      },
    });
  }
  await db.collection("users").createIndex({ email: 1 }, { unique: true });

  // Location history collection
  const existingLoc = await db.listCollections({ name: "location_history" }).toArray();
  if (existingLoc.length === 0) {
    await db.createCollection("location_history");
  }
  await db.collection("location_history").createIndex({ userId: 1, timestamp: -1 });

  console.log("DB init completed");
};

export default initDB;

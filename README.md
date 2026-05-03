# 📍 LiveTracker — Real-time Location Sharing

A real-time live location tracking system. Authenticated users share their GPS coordinates and see others moving on a map — powered by Node.js, Apache Kafka, Socket.IO, and MongoDB.

## 🚀 Tech Stack

| Layer | Technology |
|---|---|
| **Backend** | Node.js, Express 5 |
| **Real-time** | Socket.IO |
| **Message Queue** | Apache Kafka (Local via Docker) |
| **Auth** | JWT (access + refresh tokens), bcrypt |
| **Database** | MongoDB |
| **Map & UI** | Vanilla HTML/CSS/JS, Leaflet.js + CartoDB dark tiles |

## ✨ Features

- **JWT Authentication:** Login/register without email verification.
- **Secure WebSockets:** Socket.IO auth middleware rejects unauthenticated connections.
- **Real-time Tracking:** Location sent every 10 seconds via Socket.IO → Kafka → Broadcast.
- **Scalable Architecture:** Two independent Kafka consumer groups:
  - `socket-broadcaster`: Real-time updates to all connected clients.
  - `database-processor`: Batches MongoDB writes every 5 seconds (runs as a separate process).
- **Interactive Map:** Dark-themed map with pulsing "you are here" marker, stale user cleanup, and click-to-pan.
- **Auto-reconnect:** Graceful handling of network disconnections.

## 📋 Prerequisites

Before you begin, ensure you have the following installed:
* **Node.js** (v18 or higher)
* **Docker Desktop** (Required to run the local Kafka cluster)
* **MongoDB** (Local instance or a free cluster on MongoDB Atlas)

## 🛠️ Local Setup & Installation

### 1. Clone the repository

```bash
git clone https://github.com/your-username/live-location-tracker.git
cd live-location-tracker
npm install
```

### 2. Set up environment

```bash
cp .env.example .env
# Edit .env with your MongoDB URI and JWT secrets
```

### 3. Start Kafka with Docker

```bash
docker compose up -d
```

Wait ~10 seconds for Kafka to be ready, then create the topic:

```bash
npm run kafka:setup
```

### 4. Run the app

Terminal 1 — main server:
```bash
npm run dev
```

Terminal 2 — database processor:
```bash
npm run db:processor
```

Open `http://localhost:8000`

### Step 5 — Test real-time (for demo video)
Open two browser windows side by side (or two different browsers). Register two different accounts, log in on each, click Start Sharing on both. You'll see each other's markers move on the map in real time.

## Environment Variables

```env
PORT=8000
NODE_env=development

# MongoDB
db_connection=mongodb+srv://user:pass@cluster.mongodb.net/
DB_NAME=live_location_tracker

# JWT
JWT_ACCESS_SECRET=any_long_random_string
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_SECRET=another_long_random_string
JWT_REFRESH_EXPIRES_IN=7d

# Kafka
KAFKA_BROKER=localhost:9092
KAFKA_CLIENT_ID=live-location-tracker
KAFKA_TOPIC=location-updates

APP_NAME=LiveTracker
APP_URL=http://localhost:8000
```

## Auth Flow

```
POST /api/auth/register  → create account (active immediately)
POST /api/auth/login     → returns accessToken + sets refreshToken cookie
POST /api/auth/refresh-token → new access token using cookie
POST /api/auth/logout    → clears refresh token
GET  /api/auth/me        → current user profile (requires Bearer token)
```

Socket connection: client passes `auth: { token: "Bearer <accessToken>" }` in Socket.IO handshake. Server middleware verifies JWT before allowing connection.

## Kafka Event Flow

```
[Browser] 
  ↓  client:location:update { latitude, longitude }
[Socket.IO Server]
  ↓  validates data, adds userId/userName from JWT
[Kafka Producer]
  → publishes to "location-updates" topic (keyed by userId)
[Consumer Group: socket-broadcaster]
  ↓  receives event
  → io.emit("server:location:update") to all sockets
[Consumer Group: database-processor]  ← separate process
  ↓  receives same event independently
  → batches events, writes to MongoDB every 5 seconds
```

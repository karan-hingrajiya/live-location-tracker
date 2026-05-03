// ── State ──────────────────────────────────────────────────────────────────────
let socket       = null;
let map          = null;
let myMarker     = null;
let isSharing    = false;
let shareInterval= null;
let accessToken  = localStorage.getItem("accessToken")  || null;
let currentUser  = JSON.parse(localStorage.getItem("currentUser") || "null");

// userId → { marker, userName, latitude, longitude, lastUpdate }
const remoteMarkers = new Map();

// ── Boot ────────────────────────────────────────────────────────────────────────
window.addEventListener("DOMContentLoaded", () => {
  if (currentUser && accessToken) {
    showApp();
  }
});

// ── Auth Tab Switch ─────────────────────────────────────────────────────────────
function switchAuthTab(tab) {
  document.getElementById("login-form").classList.toggle("hidden", tab !== "login");
  document.getElementById("register-form").classList.toggle("hidden", tab !== "register");
  document.querySelectorAll(".tab-btn").forEach((btn, i) => {
    btn.classList.toggle("active", i === (tab === "login" ? 0 : 1));
  });
  document.getElementById("login-error").textContent = "";
  document.getElementById("register-error").textContent = "";
}

// ── Login ────────────────────────────────────────────────────────────────────────
async function handleLogin(e) {
  e.preventDefault();
  const errEl = document.getElementById("login-error");
  const btn   = document.getElementById("login-btn");
  errEl.textContent = "";
  setLoading(btn, true);

  try {
    const res  = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email:    document.getElementById("login-email").value,
        password: document.getElementById("login-password").value,
      }),
    });
    const json = await res.json();
    if (!json.status) throw new Error(json.message);

    accessToken  = json.data.accessToken;
    currentUser  = json.data.user;
    localStorage.setItem("accessToken",  accessToken);
    localStorage.setItem("currentUser",  JSON.stringify(currentUser));
    showApp();
  } catch (err) {
    errEl.textContent = err.message;
  } finally {
    setLoading(btn, false);
  }
}

// ── Register ─────────────────────────────────────────────────────────────────────
async function handleRegister(e) {
  e.preventDefault();
  const errEl = document.getElementById("register-error");
  const btn   = document.getElementById("register-btn");
  errEl.textContent = "";
  setLoading(btn, true);

  try {
    const res  = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name:     document.getElementById("reg-name").value,
        email:    document.getElementById("reg-email").value,
        password: document.getElementById("reg-password").value,
      }),
    });
    const json = await res.json();
    if (!json.status) throw new Error(json.message);

    showToast("Account created! Please sign in.");
    switchAuthTab("login");
    document.getElementById("login-email").value = document.getElementById("reg-email").value;
  } catch (err) {
    errEl.textContent = err.message;
  } finally {
    setLoading(btn, false);
  }
}

// ── Logout ────────────────────────────────────────────────────────────────────────
async function handleLogout() {
  stopSharing();
  if (socket) socket.disconnect();

  try {
    await fetch("/api/auth/logout", {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  } catch { /* ignore */ }

  accessToken  = null;
  currentUser  = null;
  localStorage.removeItem("accessToken");
  localStorage.removeItem("currentUser");

  document.getElementById("app-screen").classList.add("hidden");
  document.getElementById("auth-screen").classList.remove("hidden");
  remoteMarkers.clear();
  showToast("Logged out");
}

// ── Show App ──────────────────────────────────────────────────────────────────────
function showApp() {
  document.getElementById("auth-screen").classList.add("hidden");
  document.getElementById("app-screen").classList.remove("hidden");

  // Set user info in header
  const name = currentUser?.name || "User";
  document.getElementById("user-name-display").textContent = name;
  document.getElementById("user-avatar").textContent = name.charAt(0).toUpperCase();

  initMap();
  connectSocket();
}

// ── Map ───────────────────────────────────────────────────────────────────────────
function initMap() {
  if (map) return;

  map = L.map("map").setView([20.5937, 78.9629], 5); // India center

  L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
    attribution: '&copy; <a href="https://carto.com/">CARTO</a>',
    maxZoom: 19,
  }).addTo(map);
}

// ── Socket.IO ────────────────────────────────────────────────────────────────────
function connectSocket() {
  socket = io({
    auth: { token: `Bearer ${accessToken}` },
    reconnectionAttempts: 5,
    reconnectionDelay: 2000,
  });

  socket.on("connect", () => {
    console.log("[Socket] Connected:", socket.id);
    setBadge("ws-badge", "ok", "● Connected");
  });

  socket.on("disconnect", (reason) => {
    console.log("[Socket] Disconnected:", reason);
    setBadge("ws-badge", "warn", "● Reconnecting");
  });

  socket.on("connect_error", (err) => {
    console.error("[Socket] Auth/Connect error:", err.message);
    setBadge("ws-badge", "off", "● Error");
    showToast("Connection error: " + err.message);
  });

  // Snapshot of current online users when we first connect
  socket.on("server:online:snapshot", (users) => {
    users.forEach(addOrUpdateRemoteMarker);
    updateSidebar();
  });

  // Someone's location changed
  socket.on("server:location:update", (data) => {
    if (data.userId === currentUser?._id?.toString()) return; // skip own updates
    addOrUpdateRemoteMarker(data);
    updateSidebar();
  });

  // Someone left
  socket.on("server:user:left", ({ userId }) => {
    if (remoteMarkers.has(userId)) {
      map.removeLayer(remoteMarkers.get(userId).marker);
      remoteMarkers.delete(userId);
      updateSidebar();
      showToast("A user left the map");
    }
  });

  socket.on("server:error", ({ message }) => {
    showToast("⚠ " + message);
  });
}

// ── Location Sharing ──────────────────────────────────────────────────────────────
function toggleSharing() {
  if (isSharing) {
    stopSharing();
  } else {
    startSharing();
  }
}

function startSharing() {
  if (!navigator.geolocation) {
    showToast("Geolocation not supported in this browser");
    return;
  }

  sendLocation(); // send immediately
  shareInterval = setInterval(sendLocation, 10_000); // then every 10s
  isSharing = true;

  document.getElementById("share-btn-text").textContent = "■ Stop Sharing";
  document.getElementById("share-btn").classList.add("active");
  setBadge("share-badge", "share", "● Sharing Live");
  document.getElementById("my-location-card").classList.remove("hidden");
}

function stopSharing() {
  clearInterval(shareInterval);
  shareInterval = null;
  isSharing = false;

  document.getElementById("share-btn-text").textContent = "▶ Start Sharing";
  document.getElementById("share-btn").classList.remove("active");
  setBadge("share-badge", "off", "○ Not Sharing");
  document.getElementById("my-location-card").classList.add("hidden");

  if (myMarker) {
    map.removeLayer(myMarker);
    myMarker = null;
  }
}

function sendLocation() {
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const { latitude, longitude } = pos.coords;

      socket.emit("client:location:update", { latitude, longitude });

      // Update my own marker on map
      if (!myMarker) {
        const icon = L.divIcon({
          className: "",
          html: `<div class="my-marker-pulse"></div>`,
          iconSize: [14, 14],
          iconAnchor: [7, 7],
        });
        myMarker = L.marker([latitude, longitude], { icon })
          .addTo(map)
          .bindPopup(`<div class="popup-name">📍 You</div><div class="popup-coords">${latitude.toFixed(5)}, ${longitude.toFixed(5)}</div>`);
        map.setView([latitude, longitude], 14);
      } else {
        myMarker.setLatLng([latitude, longitude]);
        myMarker.setPopupContent(`<div class="popup-name">📍 You</div><div class="popup-coords">${latitude.toFixed(5)}, ${longitude.toFixed(5)}</div>`);
      }

      document.getElementById("my-coords").textContent =
        `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
    },
    (err) => {
      showToast("Location error: " + err.message);
      stopSharing();
    },
    { enableHighAccuracy: true, timeout: 8000 }
  );
}

// ── Remote Markers ────────────────────────────────────────────────────────────────
function addOrUpdateRemoteMarker(data) {
  const { userId, userName, latitude, longitude, timestamp } = data;
  const ts = timestamp ? new Date(timestamp).toLocaleTimeString() : "—";

  if (remoteMarkers.has(userId)) {
    const info = remoteMarkers.get(userId);
    info.marker.setLatLng([latitude, longitude]);
    info.marker.setPopupContent(buildPopup(userName, latitude, longitude, ts));
    info.latitude   = latitude;
    info.longitude  = longitude;
    info.lastUpdate = ts;
  } else {
    const marker = L.marker([latitude, longitude])
      .addTo(map)
      .bindPopup(buildPopup(userName, latitude, longitude, ts));

    remoteMarkers.set(userId, { marker, userName, latitude, longitude, lastUpdate: ts });
    showToast(`📍 ${userName} joined the map`);
  }
}

function buildPopup(name, lat, lng, ts) {
  return `
    <div class="popup-name">👤 ${name}</div>
    <div class="popup-coords">${lat.toFixed(5)}, ${lng.toFixed(5)}</div>
    <div class="popup-ts">Updated: ${ts}</div>
  `;
}

// ── Sidebar User List ──────────────────────────────────────────────────────────────
function updateSidebar() {
  const list  = document.getElementById("user-list");
  const count = document.getElementById("online-count");
  count.textContent = remoteMarkers.size;

  if (remoteMarkers.size === 0) {
    list.innerHTML = `<p class="sidebar-empty">No other users online</p>`;
    return;
  }

  list.innerHTML = "";
  for (const [userId, info] of remoteMarkers) {
    const el = document.createElement("div");
    el.className = "user-item";
    el.innerHTML = `
      <div class="user-item-avatar">${info.userName.charAt(0).toUpperCase()}</div>
      <div class="user-item-info">
        <div class="user-item-name">${info.userName}</div>
        <div class="user-item-coords">${info.latitude?.toFixed(4) ?? "—"}, ${info.longitude?.toFixed(4) ?? "—"}</div>
      </div>
      <div class="user-item-dot"></div>
    `;
    // Click on sidebar user → pan map to them
    el.addEventListener("click", () => {
      map.setView([info.latitude, info.longitude], 14);
      info.marker.openPopup();
    });
    list.appendChild(el);
  }
}

// ── Helpers ────────────────────────────────────────────────────────────────────────
function setBadge(id, type, text) {
  const el = document.getElementById(id);
  el.className = `badge badge-${type}`;
  el.textContent = text;
}

function setLoading(btn, loading) {
  btn.disabled = loading;
  btn.querySelector(".btn-text").classList.toggle("hidden", loading);
  btn.querySelector(".btn-loader").classList.toggle("hidden", !loading);
}

let toastTimer;
function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 3200);
}

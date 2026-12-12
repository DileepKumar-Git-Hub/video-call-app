const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const { v4: uuidv4 } = require("uuid");
const path = require("path");

const app = express();
const server = http.createServer(app);
const allowedOrigins = (process.env.CORS_ORIGIN || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const io = new Server(server, {
  cors: {
    origin: allowedOrigins.length ? allowedOrigins : true,
    methods: ["GET", "POST"],
    credentials: true,
  },
  maxHttpBufferSize: 256 * 1024,
});

app.disable("x-powered-by");
app.use(express.json({ limit: "32kb" }));
app.use(express.static(path.join(__dirname, "public"), {
  maxAge: process.env.NODE_ENV === "production" ? "1h" : 0,
  etag: true,
}));

// Store rooms and their participants
const rooms = new Map();
const MAX_PARTICIPANTS = Number(process.env.MAX_PARTICIPANTS || 12);
const ROOM_CODE_PATTERN = /^[A-Z0-9]{8}$/;

function normalizeRoomId(value) {
  if (typeof value !== "string") return "";
  return value.trim().toUpperCase();
}

function normalizeName(value) {
  if (typeof value !== "string") return "";
  return value.trim().replace(/\s+/g, " ").slice(0, 32);
}

function ensureRoom(roomId) {
  if (!rooms.has(roomId)) rooms.set(roomId, new Map());
  return rooms.get(roomId);
}

function leaveRoom(socket) {
  const { roomId, userName } = socket;
  if (!roomId) return;

  const room = rooms.get(roomId);
  room?.delete(socket.id);
  if (room && room.size === 0) rooms.delete(roomId);

  socket.to(roomId).emit("user-left", { socketId: socket.id, userName });
  socket.leave(roomId);
  delete socket.roomId;
  delete socket.userName;
}

function isMember(socket, roomId) {
  return socket.roomId === roomId && rooms.get(roomId)?.has(socket.id);
}

function isMemberOfTarget(socket, targetId) {
  if (!socket.roomId) return false;
  const room = rooms.get(socket.roomId);
  return Boolean(room?.has(targetId) && targetId !== socket.id);
}

function validUrlPayload(url) {
  if (typeof url !== "string" || url.length > 2048) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.get("/room/:roomId", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "room.html"));
});

app.get("/create-room", (req, res) => {
  let roomId;
  do {
    roomId = uuidv4().replace(/-/g, "").slice(0, 8).toUpperCase();
  } while (rooms.has(roomId));
  ensureRoom(roomId);
  res.json({ roomId });
});

app.get("/healthz", (req, res) => {
  res.json({
    status: "ok",
    rooms: rooms.size,
    participants: Array.from(rooms.values()).reduce((count, room) => count + room.size, 0),
  });
});

app.get("/api/config", (req, res) => {
  const iceServers = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ];
  if (process.env.TURN_URL) {
    iceServers.push({
      urls: process.env.TURN_URL.split(",").map((url) => url.trim()).filter(Boolean),
      username: process.env.TURN_USERNAME || undefined,
      credential: process.env.TURN_CREDENTIAL || undefined,
    });
  }
  res.set("Cache-Control", "no-store");
  res.json({ iceServers, maxParticipants: MAX_PARTICIPANTS });
});

app.use((req, res) => {
  res.status(404).json({ error: "Not found" });
});

app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({ error: "Invalid JSON" });
  }
  console.error("Unhandled HTTP error:", err);
  res.status(500).json({ error: "Internal server error" });
});

io.on("connection", (socket) => {
  console.log(`User connected: ${socket.id}`);

  // Join a room
  socket.on("join-room", (payload = {}, ack) => {
    const roomId = normalizeRoomId(payload.roomId);
    const userName = normalizeName(payload.userName);
    if (!ROOM_CODE_PATTERN.test(roomId)) {
      if (typeof ack === "function") ack({ ok: false, error: "Invalid room code" });
      return;
    }
    if (userName.length < 2) {
      if (typeof ack === "function") ack({ ok: false, error: "Please enter a valid name" });
      return;
    }

    const room = ensureRoom(roomId);
    if (!room.has(socket.id) && room.size >= MAX_PARTICIPANTS) {
      if (typeof ack === "function") ack({ ok: false, error: "This meeting is full" });
      return;
    }

    const isNewMember = !room.has(socket.id);
    if (socket.roomId && socket.roomId !== roomId) leaveRoom(socket);

    socket.join(roomId);
    socket.roomId = roomId;
    socket.userName = userName;
    room.set(socket.id, { userName, socketId: socket.id });

    // Send list of existing users to the new joiner
    const existingUsers = Array.from(room.entries())
      .filter(([id]) => id !== socket.id)
      .map(([id, data]) => ({ socketId: id, userName: data.userName }));

    socket.emit("existing-users", existingUsers);

    // Notify others that a new user joined
    if (isNewMember) socket.to(roomId).emit("user-joined", { socketId: socket.id, userName });
    if (typeof ack === "function") ack({ ok: true, roomId, userName });
    console.log(`${userName} joined room ${roomId}`);
  });

  // WebRTC Signaling: Offer
  socket.on("offer", ({ to, offer } = {}) => {
    if (!isMemberOfTarget(socket, to) || !offer || typeof offer !== "object") return;
    io.to(to).emit("offer", { from: socket.id, offer, userName: socket.userName });
  });

  // WebRTC Signaling: Answer
  socket.on("answer", ({ to, answer } = {}) => {
    if (!isMemberOfTarget(socket, to) || !answer || typeof answer !== "object") return;
    io.to(to).emit("answer", { from: socket.id, answer });
  });

  // WebRTC Signaling: ICE Candidate
  socket.on("ice-candidate", ({ to, candidate } = {}) => {
    if (!isMemberOfTarget(socket, to) || !candidate || typeof candidate !== "object") return;
    io.to(to).emit("ice-candidate", { from: socket.id, candidate });
  });

  // Screen share started
  socket.on("screen-share-started", ({ roomId } = {}) => {
    roomId = normalizeRoomId(roomId);
    if (!isMember(socket, roomId)) return;
    socket.to(roomId).emit("screen-share-started", { socketId: socket.id, userName: socket.userName });
  });

  // Screen share stopped
  socket.on("screen-share-stopped", ({ roomId } = {}) => {
    roomId = normalizeRoomId(roomId);
    if (!isMember(socket, roomId)) return;
    socket.to(roomId).emit("screen-share-stopped", { socketId: socket.id });
  });

  // YouTube sync events
  socket.on("youtube-url", ({ roomId, url } = {}) => {
    roomId = normalizeRoomId(roomId);
    url = validUrlPayload(url);
    if (!isMember(socket, roomId) || !url) return;
    socket.to(roomId).emit("youtube-url", { url, from: socket.userName });
  });

  socket.on("youtube-play", ({ roomId, time } = {}) => {
    roomId = normalizeRoomId(roomId);
    if (!isMember(socket, roomId) || !Number.isFinite(time) || time < 0) return;
    socket.to(roomId).emit("youtube-play", { time });
  });

  socket.on("youtube-pause", ({ roomId, time } = {}) => {
    roomId = normalizeRoomId(roomId);
    if (!isMember(socket, roomId) || !Number.isFinite(time) || time < 0) return;
    socket.to(roomId).emit("youtube-pause", { time });
  });

  socket.on("youtube-seek", ({ roomId, time } = {}) => {
    roomId = normalizeRoomId(roomId);
    if (!isMember(socket, roomId) || !Number.isFinite(time) || time < 0) return;
    socket.to(roomId).emit("youtube-seek", { time });
  });

  // Chat message
  socket.on("chat-message", ({ roomId, message } = {}) => {
    roomId = normalizeRoomId(roomId);
    if (!isMember(socket, roomId) || typeof message !== "string") return;
    message = message.trim().slice(0, 2000);
    if (!message) return;
    io.to(roomId).emit("chat-message", {
      message,
      userName: socket.userName,
      time: new Date().toLocaleTimeString(),
      id: socket.id,
    });
  });

  // Raise hand
  socket.on("raise-hand", ({ roomId } = {}) => {
    roomId = normalizeRoomId(roomId);
    if (!isMember(socket, roomId)) return;
    socket.to(roomId).emit("raise-hand", { socketId: socket.id, userName: socket.userName });
  });

  // Toggle media state (for UI sync)
  socket.on("media-state", ({ roomId, video, audio } = {}) => {
    roomId = normalizeRoomId(roomId);
    if (!isMember(socket, roomId) || typeof video !== "boolean" || typeof audio !== "boolean") return;
    socket.to(roomId).emit("media-state", {
      socketId: socket.id,
      video,
      audio,
    });
  });

  // Disconnect
  socket.on("disconnect", () => {
    leaveRoom(socket);
    console.log(`User disconnected: ${socket.id}`);
  });
});

const PORT = Number(process.env.PORT || 3000);
if (require.main === module) {
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}

module.exports = { app, server, io, rooms };
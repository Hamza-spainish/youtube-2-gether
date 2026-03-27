// server.js - Custom Node server to run Next.js + Socket.io together
// This is needed because Vercel serverless doesn't support persistent Socket.io
// For Vercel, we use a different approach via the API route

const { createServer } = require("http");
const { parse } = require("url");
const next = require("next");
const { Server } = require("socket.io");

const dev = process.env.NODE_ENV !== "production";
const hostname = "localhost";
const port = process.env.PORT || 3000;

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

// In-memory room storage
// rooms = { roomId: { host: socketId, users: { socketId: { name, id } }, videoState: {...}, chat: [...] } }
const rooms = {};

function generateRoomId() {
  return Math.floor(1000 + Math.random() * 9000).toString();
}

app.prepare().then(() => {
  const httpServer = createServer(async (req, res) => {
    try {
      const parsedUrl = parse(req.url, true);
      await handle(req, res, parsedUrl);
    } catch (err) {
      console.error("Error occurred handling", req.url, err);
      res.statusCode = 500;
      res.end("internal server error");
    }
  });

  const io = new Server(httpServer, {
    path: "/api/socketio",
    addTrailingSlash: false,
    cors: {
      origin: "*",
      methods: ["GET", "POST"],
    },
  });

  io.on("connection", (socket) => {
    console.log("Client connected:", socket.id);

    // ── CREATE ROOM ──────────────────────────────────────────────
    socket.on("create-room", ({ username }, callback) => {
      let roomId = generateRoomId();
      // Make sure room ID is unique
      while (rooms[roomId]) {
        roomId = generateRoomId();
      }

      rooms[roomId] = {
        host: socket.id,
        users: {
          [socket.id]: { name: username, id: socket.id },
        },
        videoState: {
          videoId: null,
          playing: false,
          currentTime: 0,
          updatedAt: Date.now(),
        },
        chat: [],
      };

      socket.join(roomId);
      socket.data.roomId = roomId;
      socket.data.username = username;

      console.log(`Room ${roomId} created by ${username}`);
      callback({ success: true, roomId });
    });

    // ── JOIN ROOM ────────────────────────────────────────────────
    socket.on("join-room", ({ roomId, username }, callback) => {
      const room = rooms[roomId];

      if (!room) {
        return callback({ success: false, error: "Room not found" });
      }

      // Add user to room
      room.users[socket.id] = { name: username, id: socket.id };
      socket.join(roomId);
      socket.data.roomId = roomId;
      socket.data.username = username;

      // Tell everyone else this user joined
      socket.to(roomId).emit("user-joined", {
        user: { name: username, id: socket.id },
        users: Object.values(room.users),
        host: room.host,
      });

      console.log(`${username} joined room ${roomId}`);

      callback({
        success: true,
        roomId,
        host: room.host,
        users: Object.values(room.users),
        videoState: room.videoState,
        chat: room.chat.slice(-50), // Send last 50 messages
      });
    });

    // ── VIDEO SYNC: PLAY ─────────────────────────────────────────
    socket.on("video-play", ({ roomId, currentTime }) => {
      const room = rooms[roomId];
      if (!room || room.host !== socket.id) return; // Only host can control

      room.videoState.playing = true;
      room.videoState.currentTime = currentTime;
      room.videoState.updatedAt = Date.now();

      socket.to(roomId).emit("video-play", { currentTime });
    });

    // ── VIDEO SYNC: PAUSE ────────────────────────────────────────
    socket.on("video-pause", ({ roomId, currentTime }) => {
      const room = rooms[roomId];
      if (!room || room.host !== socket.id) return;

      room.videoState.playing = false;
      room.videoState.currentTime = currentTime;
      room.videoState.updatedAt = Date.now();

      socket.to(roomId).emit("video-pause", { currentTime });
    });

    // ── VIDEO SYNC: SEEK ─────────────────────────────────────────
    socket.on("video-seek", ({ roomId, currentTime }) => {
      const room = rooms[roomId];
      if (!room || room.host !== socket.id) return;

      room.videoState.currentTime = currentTime;
      room.videoState.updatedAt = Date.now();

      socket.to(roomId).emit("video-seek", { currentTime });
    });

    // ── VIDEO SYNC: CHANGE VIDEO ─────────────────────────────────
    socket.on("video-change", ({ roomId, videoId }) => {
      const room = rooms[roomId];
      if (!room || room.host !== socket.id) return;

      room.videoState.videoId = videoId;
      room.videoState.playing = false;
      room.videoState.currentTime = 0;
      room.videoState.updatedAt = Date.now();

      socket.to(roomId).emit("video-change", { videoId });
    });

    // ── CHAT MESSAGE ─────────────────────────────────────────────
    socket.on("chat-message", ({ roomId, message }) => {
      const room = rooms[roomId];
      if (!room) return;

      const user = room.users[socket.id];
      if (!user) return;

      const chatMsg = {
        id: Date.now() + Math.random(),
        userId: socket.id,
        username: user.name,
        message,
        type: "text",
        timestamp: Date.now(),
      };

      room.chat.push(chatMsg);
      // Keep chat history reasonable
      if (room.chat.length > 200) room.chat.shift();

      io.to(roomId).emit("chat-message", chatMsg);
    });

    // ── EMOJI REACTION ───────────────────────────────────────────
    socket.on("emoji-reaction", ({ roomId, emoji }) => {
      const room = rooms[roomId];
      if (!room) return;

      const user = room.users[socket.id];
      if (!user) return;

      const reactionMsg = {
        id: Date.now() + Math.random(),
        userId: socket.id,
        username: user.name,
        message: emoji,
        type: "emoji",
        timestamp: Date.now(),
      };

      room.chat.push(reactionMsg);

      io.to(roomId).emit("chat-message", reactionMsg);
    });

    // ── TRANSFER HOST ────────────────────────────────────────────
    socket.on("transfer-host", ({ roomId, newHostId }) => {
      const room = rooms[roomId];
      if (!room || room.host !== socket.id) return;
      if (!room.users[newHostId]) return;

      room.host = newHostId;

      io.to(roomId).emit("host-changed", {
        newHost: newHostId,
        users: Object.values(room.users),
      });
    });

    // ── USERNAME CHANGE ──────────────────────────────────────────
    socket.on("change-username", ({ roomId, newUsername }) => {
      const room = rooms[roomId];
      if (!room || !room.users[socket.id]) return;

      room.users[socket.id].name = newUsername;
      socket.data.username = newUsername;

      io.to(roomId).emit("user-updated", {
        userId: socket.id,
        username: newUsername,
        users: Object.values(room.users),
      });
    });

    // ── DISCONNECT ───────────────────────────────────────────────
    socket.on("disconnect", () => {
      const roomId = socket.data.roomId;
      const room = rooms[roomId];

      if (!room) return;

      const username = socket.data.username;
      delete room.users[socket.id];

      // If room is empty, delete it
      if (Object.keys(room.users).length === 0) {
        delete rooms[roomId];
        console.log(`Room ${roomId} deleted (empty)`);
        return;
      }

      // If host left, assign new host
      let newHost = room.host;
      if (room.host === socket.id) {
        newHost = Object.keys(room.users)[0];
        room.host = newHost;
      }

      io.to(roomId).emit("user-left", {
        userId: socket.id,
        username,
        users: Object.values(room.users),
        host: room.host,
      });

      console.log(`${username} left room ${roomId}`);
    });
  });

  httpServer
    .once("error", (err) => {
      console.error(err);
      process.exit(1);
    })
    .listen(port, () => {
      console.log(`> Ready on http://${hostname}:${port}`);
    });
});

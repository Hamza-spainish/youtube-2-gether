# 🎬 YouTube Watch Party

Watch YouTube videos in sync with friends in real-time. Create a room, share the link, and enjoy videos together!

## Features

- 🏠 **Room System** — 4-digit room codes, shareable links
- 👑 **Host Controls** — Only host can play/pause/seek/change video
- 🔄 **Real-time Sync** — All users stay in sync via Socket.io
- 💬 **Live Chat** — Chat with everyone in the room
- 😂 **Emoji Reactions** — Quick emoji buttons
- 👥 **User List** — See who's in the room, transfer host
- 📱 **Mobile Responsive** — Works on phones and tablets

## Deploy to Vercel

1. Push this project to a GitHub repository
2. Go to [vercel.com](https://vercel.com) and import the repo
3. Deploy — no environment variables needed!

> **Note:** Socket.io on Vercel serverless has limitations. For best performance with many users, deploy to a VPS (Railway, Render, DigitalOcean) using the custom `server.js`.

## Run Locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

## Deploy to Railway / Render (Recommended for production)

These platforms support long-running Node.js servers, which work better with Socket.io:

1. Connect your GitHub repo
2. Set start command to: `npm start`
3. Deploy!

## Project Structure

```
/pages
  index.js          — Home page (create/join room)
  404.js            — 404 page
  /room
    [id].js         — Room page (main app)
  /api
    socketio.js     — Socket.io server (Vercel compatible)
/hooks
  useSocket.js      — Socket.io custom hook
/styles
  globals.css       — Global styles
server.js           — Custom server (for Railway/Render/VPS)
next.config.js      — Next.js config
package.json
```

## Tech Stack

- **Next.js** — React framework
- **Socket.io** — Real-time communication
- **YouTube IFrame API** — Video playback
- **CSS Variables** — Theming

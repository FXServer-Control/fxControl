// server.js
const http = require("http");
const next = require("next");
const { Server } = require("socket.io");
const runtime = require("./lib/runtime");
const { getStatus } = require("./lib/fxserver");

const dev = process.env.NODE_ENV !== "production";
const app = next({ dev });
const handle = app.getRequestHandler();

const PORT = process.env.PANEL_PORT || 40130;

app.prepare().then(() => {
  const server = http.createServer((req, res) => handle(req, res));

  const io = new Server(server, {
    path: "/socket.io",
    cors: { origin: "*" },
  });

  runtime.setIO(io);

  function sendBacklog(socket, reason = "sync") {
    const st = getStatus();
    const last = (st.lastLines || []).slice(-400); // tune this
    if (last.length) {
      socket.emit(
        "console:chunk",
        `\r\n[fxControl] Backlog ${reason} (${last.length} lines)\r\n`
      );
      socket.emit("console:chunk", last.join("\r\n") + "\r\n");
    } else {
      socket.emit(
        "console:chunk",
        `\r\n[fxControl] Backlog ${reason}: (empty)\r\n`
      );
    }
    socket.emit("server:status", { status: st.status });
  }

  io.on("connection", (socket) => {
    console.log("[fxControl] WS connected:", socket.id);

    // TEST: send a chunk every 1s to prove client receives console:chunk
    // const t = setInterval(() => {
    // socket.emit("console:chunk", `[fxControl] ping ${Date.now()}\r\n`);
    // }, 1000);

    socket.on("disconnect", () => clearInterval());
  });

 server.listen(PORT, () => {
  console.log(`[fxControl] Panel running on http://localhost:${PORT}`);
});
});

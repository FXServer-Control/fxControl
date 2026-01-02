// lib/rcon.js
const net = require("net");

function rconSend({ host, port, password, command, timeoutMs = 2500 }) {
  return new Promise((resolve, reject) => {
    const socket = new net.Socket();
    let done = false;

    const finish = (err, data) => {
      if (done) return;
      done = true;
      try { socket.destroy(); } catch {}
      if (err) reject(err);
      else resolve(data);
    };

    socket.setTimeout(timeoutMs);

    socket.on("timeout", () => finish(new Error("RCON timeout")));
    socket.on("error", (e) => finish(e));

    // FiveM RCON is line-based: password first, then command
    let buffer = "";
    socket.on("data", (d) => {
      buffer += d.toString("utf8");
      // We don't need perfect parsing for demo; return whatever we got
      // after first response chunk(s).
      if (buffer.length > 0) {
        // small delay to gather more data
        setTimeout(() => finish(null, buffer), 50);
      }
    });

    socket.connect(port, host, () => {
      socket.write(password + "\n");
      socket.write(command.trim() + "\n");
    });
  });
}

module.exports = { rconSend };

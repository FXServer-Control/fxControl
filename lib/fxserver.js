// lib/fxserver.js
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const runtime = require("./runtime");
const KEY = "__FXCONTROL_FXSTATE__";
const { rconSend } = require("./rcon");

// Small in-memory state for demo
const state = global[KEY] || (global[KEY] = {
  status: "stopped",
  proc: null,
  lastLines: [],
  maxLines: 2000,
  startedAt: null,
})

function pushLine(line) {
  if (line == null) return;
  state.lastLines.push(line);
  if (state.lastLines.length > state.maxLines) {
    state.lastLines = state.lastLines.slice(-state.maxLines);
  }
}

function emitStatus() {
  const io = runtime.getIO();
  if (!io) return;
  io.emit("server:status", { status: state.status });
}

function emitChunk(chunk) {
  const io = runtime.getIO();
  if (!io) {
    // if this prints, that's why you see console.log but nothing on site
    console.log("[fxControl] emitChunk: NO IO (dropping)", chunk.slice(0, 80));
    return;
  }
  io.emit("console:chunk", chunk);
}

function getStatus() {
  return {
    status: state.status,
    pid: state.proc?.pid || null,
    startedAt: state.startedAt,
    lastLines: state.lastLines,
    alive: !!state.proc && state.proc.exitCode === null,
  };
}

function startFxServer({ fxserverPath, workingDir, args }) {
  if (state.proc) {
    return { ok: false, error: "FXServer is already running." };
  }

  // Validate paths
  if (!fxserverPath || !fs.existsSync(fxserverPath)) {
    return { ok: false, error: `FXSERVER_PATH not found: ${fxserverPath}` };
  }
  if (!workingDir || !fs.existsSync(workingDir)) {
    return { ok: false, error: `INSTANCE_DIR not found: ${workingDir}` };
  }

  // Validate server.cfg exists for +exec
  const cfgName = (args && args[1]) || "server.cfg";
  const cfgPath = path.isAbsolute(cfgName)
    ? cfgName
    : path.join(workingDir, cfgName);

  if (!fs.existsSync(cfgPath)) {
    return { ok: false, error: `server.cfg not found: ${cfgPath}` };
  }

  // Start
  state.status = "starting";
  emitStatus();
  emitChunk(`\r\n[fxControl] Starting FXServer...\r\n`);
  pushLine("[fxControl] Starting FXServer...");

  const proc = spawn(fxserverPath, args, {
  cwd: workingDir,
  windowsHide: true,
  shell: false,
  stdio: ["pipe", "pipe", "pipe"],
});


  state.proc = proc;
  state.startedAt = new Date().toISOString();

  state.status = "running";
  emitStatus();



  // Emit raw chunks live + maintain backlog as lines
  let stdoutBuf = "";
  let stderrBuf = "";

  proc.stdout.on("data", (d) => {
    // console.log("[fxControl] stdout chunk", d.length);
    const chunk = d.toString("utf8");

    // LIVE: raw chunk (ANSI-safe)
    emitChunk(chunk);

    // BACKLOG: split into lines
    stdoutBuf += chunk;
    const parts = stdoutBuf.split(/\r?\n/);
    stdoutBuf = parts.pop() || "";
    for (const line of parts) pushLine(line);
  });

  proc.stderr.on("data", (d) => {
    // console.log("[fxControl] stderr chunk", d.length);
    const chunk = d.toString("utf8");

    // LIVE
    emitChunk(chunk);

    // BACKLOG
    stderrBuf += chunk;
    const parts = stderrBuf.split(/\r?\n/);
    stderrBuf = parts.pop() || "";
    for (const line of parts) pushLine(`[stderr] ${line}`);
  });

  proc.on("error", (err) => {
    const msg = `[fxControl] Spawn error: ${err?.message || err}`;
    emitChunk(`\r\n${msg}\r\n`);
    pushLine(msg);

    state.status = "stopped";
    state.proc = null;
    emitStatus();
  });

  proc.on("exit", (code, signal) => {
    const msg = `[fxControl] FXServer exited (code=${code}, signal=${signal})`;
    emitChunk(`\r\n${msg}\r\n`);
    pushLine(msg);

    state.status = "stopped";
    state.proc = null;
    emitStatus();
  });

  return { ok: true };
}

function stopFxServer() {
  if (!state.proc) return { ok: false, error: "FXServer is not running." };

  const proc = state.proc;
  state.status = "stopping";
  emitStatus();
  emitChunk(`\r\n[fxControl] Stopping FXServer...\r\n`);
  pushLine("[fxControl] Stopping FXServer...");

  try {
    proc.kill("SIGINT");
  } catch {
    try {
      proc.kill();
    } catch {}
  }

  return { ok: true };
}

async function sendCommand(cmd) {
  const clean = cmd.trim();
  if (!clean) return { ok: false, error: "Empty command." };

  // ✅ If fxControl started FXServer, use stdin (best)
  if (state.proc && state.proc.stdin) {
    try {
      state.proc.stdin.write(clean + "\n");
      emitChunk(`\r\n> ${clean}\r\n`);
      pushLine(`> ${clean}`);
      return { ok: true, mode: "stdin" };
    } catch (e) {
      return { ok: false, error: e?.message || String(e) };
    }
  }

  // ✅ Otherwise, try RCON (attach mode)
  const host = process.env.RCON_HOST || "127.0.0.1";
  const port = parseInt(process.env.RCON_PORT || "30120", 10);
  const password = process.env.RCON_PASSWORD;

  if (!password) {
    return {
      ok: false,
      error:
        "FXServer not started by fxControl, and RCON_PASSWORD is not set. Start from fxControl or configure RCON.",
    };
  }

  try {
    emitChunk(`\r\n> ${clean}\r\n`);
    pushLine(`> ${clean}`);

    const resp = await rconSend({ host, port, password, command: clean });
    if (resp && resp.trim()) {
      emitChunk(resp.endsWith("\n") ? resp : resp + "\n");
      pushLine(resp.trim());
    }
    return { ok: true, mode: "rcon" };
  } catch (e) {
    return { ok: false, error: `RCON failed: ${e?.message || e}` };
  }
}

function debugState() {
  return {
    nodePid: process.pid,
    hasProc: !!state.proc,
    procPid: state.proc?.pid || null,
    status: state.status,
    startedAt: state.startedAt || null,
    exitCode: state.proc?.exitCode ?? null,
  };
}


module.exports = { startFxServer, stopFxServer, getStatus, sendCommand, debugState };

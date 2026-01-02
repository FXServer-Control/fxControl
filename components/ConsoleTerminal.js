import { useEffect, useRef, useState } from "react";
import "xterm/css/xterm.css";
import { io } from "socket.io-client";

export default function ConsoleTerminal() {
  const wrapRef = useRef(null);
  const elRef = useRef(null);

  const termRef = useRef(null);
  const fitRef = useRef(null);

  const socketRef = useRef(null);

  // buffer chunks that arrive before xterm is ready
  const pendingRef = useRef([]);
  // buffer chunks while paused
  const pausedBufferRef = useRef([]);

  // smart autoscroll tracking
  const viewportElRef = useRef(null);
  const userAtBottomRef = useRef(true);
  const autoScrollRef = useRef(true);
  const pausedRef = useRef(false);

  const [connected, setConnected] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);
  const [paused, setPaused] = useState(false);
  const [pausedCount, setPausedCount] = useState(0);

  // keep refs in sync with state
  useEffect(() => {
    autoScrollRef.current = autoScroll;
  }, [autoScroll]);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  const isViewportAtBottom = () => {
    const vp = viewportElRef.current;
    if (!vp) return true;
    // "near bottom" threshold
    const threshold = 6;
    const distanceFromBottom =
      vp.scrollHeight - (vp.scrollTop + vp.clientHeight);
    return distanceFromBottom <= threshold;
  };

  const syncBottomFlag = () => {
    userAtBottomRef.current = isViewportAtBottom();
  };

  const scrollToBottomIfNeeded = () => {
    const term = termRef.current;
    if (!term) return;
    if (!autoScrollRef.current) return;

    // If user is at bottom OR autoscroll is forced on, keep it pinned
    if (userAtBottomRef.current) {
      try {
        term.scrollToBottom();
      } catch {}
    }
  };

  const safeWrite = (chunk) => {
    const term = termRef.current;
    if (!term) return;

    // paused: buffer instead of writing
    if (pausedRef.current) {
      pausedBufferRef.current.push(chunk);
      // bound it
      if (pausedBufferRef.current.length > 4000)
        pausedBufferRef.current.shift();
      setPausedCount(pausedBufferRef.current.length);
      return;
    }

    term.write(chunk);
    scrollToBottomIfNeeded();
  };

  const flushBuffer = () => {
    const term = termRef.current;
    if (!term) return;

    // flush pre-init pending
    if (pendingRef.current.length) {
      for (const c of pendingRef.current) term.write(c);
      pendingRef.current = [];
    }

    // flush paused buffer
    if (pausedBufferRef.current.length) {
      for (const c of pausedBufferRef.current) term.write(c);
      pausedBufferRef.current = [];
      setPausedCount(0);
    }

    scrollToBottomIfNeeded();
  };

  const requestSync = () => {
    socketRef.current?.emit("console:sync");
  };

  const handleClear = () => {
    const term = termRef.current;
    if (!term) return;
    try {
      term.clear();
      term.writeln("[fxControl] Cleared.");
      scrollToBottomIfNeeded();
    } catch {}
  };

  const copyTextToClipboard = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      termRef.current?.writeln("\r\n[fxControl] Copied to clipboard.\r\n");
      scrollToBottomIfNeeded();
    } catch (e) {
      termRef.current?.writeln(
        `\r\n[fxControl] Copy failed: ${e?.message || e}\r\n`
      );
      scrollToBottomIfNeeded();
    }
  };

  const handleCopy = async () => {
    const term = termRef.current;
    if (!term) return;

    const sel = term.getSelection?.() || "";
    if (sel.trim()) {
      await copyTextToClipboard(sel);
      return;
    }

    // If no selection, copy last ~300 lines from backlog buffer
    // (xterm doesn't have an easy "get all text" API without walking buffer)
    try {
      const buf = term.buffer.active;
      const lines = [];
      const start = Math.max(0, buf.length - 300);
      for (let i = start; i < buf.length; i++) {
        const line = buf.getLine(i);
        if (!line) continue;
        lines.push(line.translateToString(true));
      }
      await copyTextToClipboard(lines.join("\n"));
    } catch (e) {
      term.writeln(
        `\r\n[fxControl] Copy fallback failed: ${e?.message || e}\r\n`
      );
    }
  };

  const togglePause = () => {
    setPaused((p) => !p);
    // if resuming, flush in next tick (after state updates)
    setTimeout(() => {
      if (!pausedRef.current) flushBuffer();
    }, 0);
  };

  const toggleAutoScroll = () => {
    setAutoScroll((v) => !v);
    // if turning on, jump to bottom
    setTimeout(() => {
      if (autoScrollRef.current) {
        userAtBottomRef.current = true;
        scrollToBottomIfNeeded();
      }
    }, 0);
  };

  useEffect(() => {
    let disposed = false;
    let ro = null;
    let socket = null;

    (async () => {
      // 1) Connect socket ASAP (so we never miss startup output)
      socket = io(window.location.origin, {
        path: "/socket.io",
        transports: ["websocket"],
      });
      socketRef.current = socket;

      socket.on("connect", () => {
        setConnected(true);
        // request sync on connect
        socket.emit("console:sync");
        scrollToBottomIfNeeded();
      });

      socket.on("disconnect", () => {
        setConnected(false);
        termRef.current?.writeln("\r\n[fxControl] WS disconnected.\r\n");
        scrollToBottomIfNeeded();
      });

      socket.on("connect_error", (err) => {
        termRef.current?.writeln(
          `\r\n[fxControl] WS error: ${err?.message || err}\r\n`
        );
        scrollToBottomIfNeeded();
      });

      socket.on("console:chunk", (chunk) => {
        // if xterm isn't ready yet, buffer
        if (!termRef.current) {
          pendingRef.current.push(chunk);
          if (pendingRef.current.length > 2000) pendingRef.current.shift();
          return;
        }
        safeWrite(chunk);
      });

      // 2) Init xterm
      if (!wrapRef.current || !elRef.current) return;

      await new Promise((r) => requestAnimationFrame(r));
      if (disposed) return;

      const { Terminal } = await import("xterm");
      const { FitAddon } = await import("xterm-addon-fit");

      const term = new Terminal({
        convertEol: true,
        fontSize: 12,
        scrollback: 8000,
        fontFamily:
          "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
        theme: {
          background: "#020617",
          foreground: "#e2e8f0",
          cursor: "#e2e8f0",
          selection: "rgba(226,232,240,0.25)",
        },
      });

      const fit = new FitAddon();
      term.loadAddon(fit);
      term.open(elRef.current);

      termRef.current = term;
      fitRef.current = fit;

      // grab xterm viewport for smart scroll detection
      const vp = term.element?.querySelector(".xterm-viewport");
      viewportElRef.current = vp || null;

      const doFit = () => {
        try {
          fit.fit();
        } catch {}
      };

      // fit reliably
      requestAnimationFrame(doFit);
      setTimeout(doFit, 50);
      setTimeout(doFit, 250);
      setTimeout(doFit, 750);

      ro = new ResizeObserver(() => doFit());
      ro.observe(wrapRef.current);

      // smart autoscroll: if user scrolls up, stop pinning
      if (viewportElRef.current) {
        viewportElRef.current.addEventListener("scroll", syncBottomFlag, {
          passive: true,
        });
        // initialize bottom flag
        syncBottomFlag();
      }

      // flush anything that arrived early
      flushBuffer();

      // request a sync once terminal exists
      socket.emit("console:sync");
    })();

    return () => {
      disposed = true;
      try {
        if (viewportElRef.current) {
          viewportElRef.current.removeEventListener("scroll", syncBottomFlag);
        }
      } catch {}
      try {
        ro?.disconnect();
      } catch {}
      try {
        socket?.close();
      } catch {}
      try {
        termRef.current?.dispose();
      } catch {}
      termRef.current = null;
      fitRef.current = null;
      socketRef.current = null;
      viewportElRef.current = null;
      pendingRef.current = [];
      pausedBufferRef.current = [];
      setPausedCount(0);
    };
  }, []); // mount once

  return (
    <div className="rounded-xl border border-white/10 bg-slate-950">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3 py-2">
        <div className="flex items-center gap-2 text-xs text-slate-200">
          <span
            className={`inline-flex items-center gap-2 rounded-full border px-2 py-1 ${
              connected
                ? "border-emerald-400/20 bg-emerald-400/10 text-emerald-200"
                : "border-red-400/20 bg-red-400/10 text-red-200"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                connected ? "bg-emerald-400" : "bg-red-400"
              }`}
            />
            {connected ? "Live" : "Offline"}
          </span>

          {paused && (
            <span className="rounded-full border border-amber-400/20 bg-amber-400/10 px-2 py-1 text-amber-200">
              Paused {pausedCount ? `(${pausedCount})` : ""}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={toggleAutoScroll}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
              autoScroll
                ? "border-white/10 bg-white/10 text-white"
                : "border-white/10 bg-transparent text-slate-200 hover:bg-white/5"
            }`}
          >
            Auto-scroll: {autoScroll ? "On" : "Off"}
          </button>

          <button
            onClick={togglePause}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
              paused
                ? "border-amber-400/30 bg-amber-400/10 text-amber-200"
                : "border-white/10 bg-transparent text-slate-200 hover:bg-white/5"
            }`}
          >
            {paused ? "Resume" : "Pause"}
          </button>

          <button
            onClick={handleCopy}
            className="rounded-lg border border-white/10 bg-transparent px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/5"
          >
            Copy
          </button>

          <button
            onClick={handleClear}
            className="rounded-lg border border-white/10 bg-transparent px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/5"
          >
            Clear
          </button>

          <button
            onClick={() => {
              userAtBottomRef.current = true;
              scrollToBottomIfNeeded();
            }}
            className="rounded-lg border border-white/10 bg-transparent px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/5"
          >
            Bottom
          </button>

          <button
            onClick={requestSync}
            className="rounded-lg border border-white/10 bg-transparent px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/5"
          >
            Sync
          </button>
        </div>
      </div>

      {/* Terminal */}
      <div className="p-3">
        <div ref={wrapRef} className="h-130 w-full">
          <div ref={elRef} className="h-full w-full" />
        </div>
        {/* Command input */}
        <div className="mt-3 flex items-center gap-2">
          <input
            type="text"
            placeholder="Enter FXServer command…"
            className="flex-1 rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-sm text-white outline-none placeholder:text-slate-400 focus:border-white/20"
            onKeyDown={async (e) => {
              if (e.key !== "Enter") return;

              const cmd = e.currentTarget.value.trim();
              if (!cmd) return;

              e.currentTarget.value = "";

              // ✅ show typed command in console immediately
              termRef.current?.writeln(`\r\n> ${cmd}\r\n`);

              try {
                const r = await fetch("/api/server/command", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ command: cmd }),
                });

                const j = await r.json();

                // optional: show error if command failed
                if (!j.ok) {
                  termRef.current?.writeln(
                    `\r\n[fxControl] Command failed: ${j.error}\r\n`
                  );
                }
              } catch (err) {
                termRef.current?.writeln(
                  `\r\n[fxControl] Failed to send command.\r\n`
                );
              }
            }}
          />

          <span className="text-xs text-slate-400">↵</span>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";

const ConsoleTerminal = dynamic(() => import("../components/ConsoleTerminal"), {
  ssr: false,
});

export default function Home() {
  const [status, setStatus] = useState("unknown");

  async function refresh() {
    const r = await fetch("/api/server/status");
    const j = await r.json();
    setStatus(j.status || "unknown");
  }

 async function start() {
  const r = await fetch("/api/server/start");
  const j = await r.json();

  if (!j.ok) {
    alert(`Start failed: ${j.error}\n\nDebug:\n${JSON.stringify(j.debug, null, 2)}`);
    return;
  }

  refresh();
}

  async function stop() {
    await fetch("/api/server/stop");
    refresh();
  }

  useEffect(() => {
    refresh();
  }, []);

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <div className="mx-auto max-w-[90rem] px-4 py-10">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight">fxControl</h1>
            <p className="mt-1 text-sm text-slate-300">
              Demo panel — start/stop FXServer + live console.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-slate-200">
              Status: <b className="text-white">{status}</b>
            </span>

            <button
              onClick={start}
              className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-slate-100"
            >
              Start
            </button>

            <button
              onClick={stop}
              className="rounded-xl border border-white/15 px-4 py-2 text-sm font-semibold hover:bg-white/5"
            >
              Stop
            </button>

            <button
              onClick={refresh}
              className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-slate-200 hover:bg-white/10"
            >
              Refresh
            </button>
          </div>
        </div>

        <div className="mt-6 rounded-2xl border border-white/10 bg-white/5 p-4">
          <div className="mb-3 text-sm font-semibold">Console</div>
          <ConsoleTerminal />
        </div>
      </div>
    </div>
  );
}
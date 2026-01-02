// lib/state.js
export const state = {
  proc: null,
  status: "stopped",
  lastLines: [],
};

export function pushLine(line) {
  state.lastLines.push(line);
  if (state.lastLines.length > 300) state.lastLines.shift();
}

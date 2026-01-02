const { sendCommand } = require("../../../lib/fxserver");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");

  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const { command } = req.body || {};
  if (!command || !command.trim()) {
    return res.status(400).json({ ok: false, error: "No command provided" });
  }

  const result = await sendCommand(command);
  res.status(200).json(result);
};

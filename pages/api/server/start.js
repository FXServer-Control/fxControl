const { startFxServer } = require("../../../lib/fxserver");

module.exports = function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");

  const fxserverPath = process.env.FXSERVER_PATH;
  const instanceDir = process.env.INSTANCE_DIR;
  const cfg = process.env.SERVER_CFG || "server.cfg";

  const result = startFxServer({
    fxserverPath,
    workingDir: instanceDir,
    args: ["+exec", cfg],
  });

  res.status(200).json(result);
};

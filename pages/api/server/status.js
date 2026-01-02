const { getStatus, debugState } = require("../../../lib/fxserver");

module.exports = function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.status(200).json({ ...getStatus(), debug: debugState() });
};

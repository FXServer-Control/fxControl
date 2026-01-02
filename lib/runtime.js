const KEY = "__FXCONTROL_IO__";

function setIO(io) {
  global[KEY] = io;
}

function getIO() {
  return global[KEY] || null;
}

module.exports = { setIO, getIO };
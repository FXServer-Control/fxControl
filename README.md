# fxControl

**fxControl** is a lightweight, modern control panel for **FXServer (FiveM)** focused on live console interaction, developer ergonomics, and framework-aware tooling.

It is designed to **complement existing tools like txAdmin**, not replace them.

fxControl provides a fast, clean web interface for interacting with your server’s console, issuing commands, and monitoring output in real time — built with **Next.js**, **Tailwind CSS**, and **Socket.IO**.

---

## ✨ What is fxControl?

fxControl is a web-based panel that allows server owners and developers to:

- View the FXServer console live (no refresh required)
- Send commands directly to the server
- Interact with the server during development or operations
- Lay the groundwork for framework-aware server management

It is especially useful for:
- Developers
- Script authors
- Advanced server operators
- Multi-panel setups where txAdmin is already in use

---

## 🚀 Features

### Live Console
- Real-time FXServer console output
- ANSI-aware terminal rendering (xterm)
- Automatic backlog sync on connect
- No page refresh required

### Console UX
- Smart auto-scroll (pauses when scrolling up)
- Pause / resume console output
- Copy console output (selection or recent history)
- Clear console view
- Jump to bottom & manual sync

### Command Execution
- Interactive command input
- Commands sent directly to FXServer via stdin
- Local command echo (`> command`) for clarity
- Works when FXServer is started by fxControl

### Modern Stack
- Next.js
- Tailwind CSS
- Socket.IO
- Node.js runtime controller

---

## 🧠 Philosophy

fxControl is built with these principles in mind:

- **Simple by default**
- **Fast feedback loops**
- **Plays nicely with txAdmin**
- **No unnecessary abstraction**
- **Built for expansion**

Future versions will introduce attach-mode operation, framework detection (QBCore / ESX), resource insights, and authentication — while keeping the core experience clean and responsive.

---

## ⚠️ Beta Status

fxControl is currently in **beta**.

- No authentication (local / trusted environments only)
- Single-server focus
- APIs and internals may change

Do **not** expose fxControl publicly without proper security measures.

---

## 📌 Versioning

- **v0.0.1-beta** — Initial public beta (live console)
- **v0.0.2-beta** — Console UX upgrades + command input
- **v0.0.3-beta (planned)** — Attach mode, txAdmin coexistence

---

## 🛠️ Not a Replacement for txAdmin

fxControl is **not intended to replace txAdmin**.

txAdmin remains the best tool for:
- Server deployment
- Scheduling
- Player management
- Whitelisting
- Automation

fxControl focuses on:
- Live console experience
- Developer interaction
- Framework-aware tooling (future)

They are strongest **together**.

---

## 📄 License

MIT (or your preferred license)

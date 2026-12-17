# NexMeet

[![CI](https://github.com/DileepKumar-Git-Hub/video-call-app/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/DileepKumar-Git-Hub/video-call-app/actions/workflows/ci.yml)

NexMeet is a browser-based group calling app built with WebRTC and Socket.IO. It includes room links, camera and microphone controls, chat, screen sharing, synchronized YouTube playback, and local call recording.

## Features

- One-to-one and group video calls with room codes
- Live chat, participant presence, and camera/microphone controls
- Screen sharing, synchronized YouTube playback, and local recording
- Responsive landing page and meeting interface

## Run locally

Requirements: Node.js 18 or newer and npm.

```powershell
npm install
npm start
```

Open [http://localhost:3000](http://localhost:3000). Allow camera and microphone access when prompted. To create a room, enter a display name and select **New Meeting**; share the generated eight-character code with guests.

## Network configuration

- `PORT` — HTTP port (default: `3000`)
- `MAX_PARTICIPANTS` — room capacity (default: `12`)
- `CORS_ORIGIN` — optional comma-separated origin allow-list for Socket.IO deployments
- `TURN_URL` — comma-separated TURN URLs, for example `turn:turn.example.com:3478`
- `TURN_USERNAME` / `TURN_CREDENTIAL` — credentials for the configured TURN service

The app uses Google's public STUN servers by default. STUN helps peers discover direct routes; it is not a TURN relay. For reliable connections across restrictive networks, configure a TURN service with credentials you control and deploy the app over HTTPS. No private TURN credentials are included in this repository. When `CORS_ORIGIN` is unset, Socket.IO accepts cross-origin requests; set it to a comma-separated allow-list when serving this app in production.

## Tests

```powershell
npm test
```

The signaling and HTTP integration tests use real Socket.IO clients. To run browser end-to-end tests, install the Playwright Chromium browser once and run:

```powershell
npx playwright install chromium
npx playwright test
```

The browser suite uses fake media devices and saves UI captures in `docs/screenshots/`.

## Project documentation

- [Test plan](docs/TestPlan.md)
- [Test cases](docs/TestCases.xlsx)
- [Bug report](docs/BugReport.xlsx)
- [Call architecture](docs/architecture.png)
- [Screenshots](docs/screenshots/)

## Project layout

```text
server.js
public/              Landing page, meeting page, styles, and browser logic
tests/               HTTP, signaling, and browser end-to-end tests
docs/                Test plan, test case workbook, bug report, and architecture
```

## Live demo

[Try the live app](https://live-video-call-app.vercel.app/).

## Author

[Dileep Kumar on GitHub](https://github.com/DileepKumar-Git-Hub)

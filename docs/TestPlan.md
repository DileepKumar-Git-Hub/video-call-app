# NexMeet Test Plan

## Purpose

Validate the HTTP application, Socket.IO room lifecycle and signaling, and the most important desktop and mobile browser flows before release.

## Scope

- Landing page, static assets, room creation, health/config endpoints, and 404 handling
- Display-name and room-code validation, room membership, presence, chat, and membership cleanup
- Restricting signaling relays to peers in the same room
- Meeting entry, responsive controls, sidebar access, and horizontal overflow
- Manual camera/microphone permission, screen sharing, recording, and YouTube playback checks

WebRTC media quality across public networks, TURN service availability, and real-device permission behavior require manual testing with suitable devices and TURN credentials.

## Test environment

- Node.js 18+ and npm
- Local NexMeet server at `http://127.0.0.1:3000`
- Automated browser tests: Playwright Chromium with fake camera and microphone
- Manual browser checks: current Chrome, Firefox, and Safari over HTTPS

## Automated execution

```powershell
npm install
npm test
npx playwright install chromium
npm run test:e2e
```

`npm test` runs the HTTP and Socket.IO integration suites. Playwright starts the app when needed and writes screenshots under `docs/screenshots/`.

## Test cases

The detailed test inventory, expected outcomes, and execution status are maintained in [TestCases.xlsx](./TestCases.xlsx). Automated cases are run by the commands above. Cases involving real camera hardware, browser permissions, TURN, screen capture, and YouTube are marked for manual execution.

## Entry and exit criteria

Begin with dependencies installed and a clean, reachable local server. HTTP/signaling tests must pass before browser tests. Release testing is complete when all automated cases pass and manual-only cases have been executed on the intended deployment and target browsers.

## Known limitations

- The default STUN configuration does not provide a media relay. Cross-network calls may require an operator-managed TURN service.
- Browser end-to-end tests use synthetic media and do not assess real camera quality, audio quality, or network resilience.
- YouTube playback and screen capture depend on third-party/browser permissions and should be manually verified.

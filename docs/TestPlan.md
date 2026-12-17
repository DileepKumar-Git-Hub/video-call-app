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
npx playwright test
```

`npm test` runs the HTTP and Socket.IO integration suites. Playwright starts the app when needed and writes screenshots under `docs/screenshots/`.

## Manual test cases

The following checks need real browser permissions, interactive media APIs, external services, or deployment/network conditions that the automated suites do not reliably reproduce. Record observed results in [TestCases.xlsx](./TestCases.xlsx); cases are **Not run** until verified in the target environment.

| ID | Scenario | Expected | Actual | Pass/fail |
|---|---|---|---|---|
| TC-017 | Allow and deny camera/microphone permissions | With permission, local media renders; when denied, the call remains usable without the denied media and provides guidance. | Not run | Not run |
| TC-018 | Mute and unmute microphone with a peer in the call | Local mute state changes and the remote participant sees the corresponding audio state. | Not run | Not run |
| TC-019 | Start and stop screen sharing | The peer sees the shared screen; stopping the share restores the camera video. | Not run | Not run |
| TC-020 | Record and save a meeting | A WebM recording downloads and plays back with the captured meeting media. | Not run | Not run |
| TC-021 | Synchronize YouTube playback | Other participants load the shared video and follow play, pause, and seek actions. | Not run | Not run |
| TC-022 | Enforce the configured room capacity | With `MAX_PARTICIPANTS=12`, the thirteenth participant is rejected with a meeting-full message. | Not run | Not run |
| TC-023 | Disconnect a participant | Remaining participants remove the departed participant and update the count; an empty room is cleaned up. | Not run | Not run |
| TC-024 | Connect through a TURN relay | On restrictive external networks, a call connects using the configured TURN service. | Not run | Not run |
| TC-025 | Relay WebRTC offers between room members | A participant in the same room receives the offer with the sender's identity. | Not run | Not run |
| TC-026 | Show landing-page validation feedback | A short name or malformed room code does not navigate and displays an actionable error. | Not run | Not run |

After running each case, replace **Actual** with the observed result and **Pass/fail** with **Pass** or **Fail**. Keep **Not run** for checks not yet executed.

## Automated test cases

The detailed test inventory, expected outcomes, and execution status are maintained in [TestCases.xlsx](./TestCases.xlsx). Automated cases are run by the commands above. Cases involving real camera hardware, browser permissions, TURN, screen capture, and YouTube are marked for manual execution.

## Entry and exit criteria

Begin with dependencies installed and a clean, reachable local server. HTTP/signaling tests must pass before browser tests. Release testing is complete when all automated cases pass and manual-only cases have been executed on the intended deployment and target browsers.

## Known limitations

- The default STUN configuration does not provide a media relay. Cross-network calls may require an operator-managed TURN service.
- Browser end-to-end tests use synthetic media and do not assess real camera quality, audio quality, or network resilience.
- YouTube playback and screen capture depend on third-party/browser permissions and should be manually verified.

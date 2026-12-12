const test = require("node:test");
const assert = require("node:assert/strict");
const { server, rooms } = require("../server");

test.before(async () => {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

function baseUrl() {
  const address = server.address();
  return `http://127.0.0.1:${address.port}`;
}

test("health endpoint reports a valid status", async () => {
  const response = await fetch(`${baseUrl()}/healthz`);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.status, "ok");
  assert.equal(typeof body.rooms, "number");
  assert.equal(typeof body.participants, "number");
});

test("create-room generates an 8-character alphanumeric code", async () => {
  const response = await fetch(`${baseUrl()}/create-room`);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.match(body.roomId, /^[A-Z0-9]{8}$/);
  assert.equal(rooms.has(body.roomId), true);
});

test("room route serves the single external meeting application", async () => {
  const response = await fetch(`${baseUrl()}/room/ABCD1234`);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /NexMeet — In Meeting/);
  assert.match(html, /href="\/style\.css"/);
  assert.match(html, /src="\/room\.js"/);
});

test("network config exposes STUN servers and room capacity", async () => {
  const response = await fetch(`${baseUrl()}/api/config`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const body = await response.json();
  assert.equal(body.maxParticipants, 12);
  assert.ok(body.iceServers.some((server) => server.urls === "stun:stun.l.google.com:19302"));
});

test("unknown routes return JSON 404", async () => {
  const response = await fetch(`${baseUrl()}/missing`);
  assert.equal(response.status, 404);
  assert.equal((await response.json()).error, "Not found");
});

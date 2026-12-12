const test = require("node:test");
const assert = require("node:assert/strict");
const { io: createClient } = require("socket.io-client");
const { server, rooms } = require("../server");

const clients = [];

test.before(async () => {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
});

test.after(async () => {
  clients.forEach((client) => client.disconnect());
  await new Promise((resolve) => server.close(resolve));
});

function baseUrl() {
  return `http://127.0.0.1:${server.address().port}`;
}

function connectClient() {
  return new Promise((resolve, reject) => {
    const client = createClient(baseUrl(), { transports: ["websocket"], reconnection: false });
    clients.push(client);
    client.once("connect", () => resolve(client));
    client.once("connect_error", reject);
  });
}

function emitWithAck(client, event, payload) {
  return new Promise((resolve) => client.emit(event, payload, resolve));
}

function waitForEvent(client, event, timeout = 1000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${event}`)), timeout);
    client.once(event, (...args) => {
      clearTimeout(timer);
      resolve(args);
    });
  });
}

async function waitForCondition(predicate, timeout = 1000) {
  const deadline = Date.now() + timeout;
  while (!predicate()) {
    if (Date.now() >= deadline) throw new Error("Timed out waiting for room cleanup");
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

test("join-room validates room codes and display names", async () => {
  const client = await connectClient();

  assert.deepEqual(await emitWithAck(client, "join-room", {
    roomId: "bad",
    userName: "Taylor",
  }), { ok: false, error: "Invalid room code" });

  assert.deepEqual(await emitWithAck(client, "join-room", {
    roomId: "ABCD1234",
    userName: "T",
  }), { ok: false, error: "Please enter a valid name" });
});

test("members receive presence and room chat messages", async () => {
  const first = await connectClient();
  const second = await connectClient();
  const firstJoined = waitForEvent(first, "user-joined");
  const existingUsers = waitForEvent(second, "existing-users");

  assert.deepEqual(await emitWithAck(first, "join-room", {
    roomId: "ROOM0001",
    userName: "Taylor",
  }), { ok: true, roomId: "ROOM0001", userName: "Taylor" });

  await emitWithAck(second, "join-room", { roomId: "ROOM0001", userName: "Morgan" });
  assert.deepEqual((await firstJoined)[0], { socketId: second.id, userName: "Morgan" });
  assert.deepEqual((await existingUsers)[0], [{ socketId: first.id, userName: "Taylor" }]);

  const receivedMessage = waitForEvent(first, "chat-message");
  second.emit("chat-message", { roomId: "ROOM0001", message: "  Hello, Taylor!  " });
  const [message] = await receivedMessage;
  assert.equal(message.message, "Hello, Taylor!");
  assert.equal(message.userName, "Morgan");
  assert.equal(message.id, second.id);
});

test("rejoining the same room does not send duplicate presence events", async () => {
  const first = await connectClient();
  const second = await connectClient();
  await emitWithAck(first, "join-room", { roomId: "ROOM0002", userName: "Avery" });
  const firstJoin = waitForEvent(first, "user-joined");
  await emitWithAck(second, "join-room", { roomId: "ROOM0002", userName: "Riley" });
  assert.equal((await firstJoin)[0].socketId, second.id);

  let duplicateJoinCount = 0;
  first.on("user-joined", () => { duplicateJoinCount += 1; });
  await emitWithAck(second, "join-room", { roomId: "ROOM0002", userName: "Riley" });
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(duplicateJoinCount, 0);
});

test("moving rooms broadcasts departure and removes old membership", async () => {
  const first = await connectClient();
  const second = await connectClient();
  await emitWithAck(first, "join-room", { roomId: "ROOM0003", userName: "Jamie" });
  await emitWithAck(second, "join-room", { roomId: "ROOM0003", userName: "Casey" });
  const departure = waitForEvent(second, "user-left");

  await emitWithAck(first, "join-room", { roomId: "ROOM0004", userName: "Jamie" });
  assert.deepEqual((await departure)[0], { socketId: first.id, userName: "Jamie" });
  assert.equal(rooms.get("ROOM0003").has(first.id), false);
  assert.equal(rooms.get("ROOM0004").has(first.id), true);
});

test("disconnecting broadcasts departure and removes an empty room", async () => {
  const departing = await connectClient();
  const remaining = await connectClient();
  const roomId = "ROOM0007";
  const departingId = departing.id;
  await emitWithAck(departing, "join-room", { roomId, userName: "Drew" });
  await emitWithAck(remaining, "join-room", { roomId, userName: "Quinn" });
  const departure = waitForEvent(remaining, "user-left");

  departing.disconnect();
  assert.deepEqual((await departure)[0], { socketId: departingId, userName: "Drew" });
  assert.equal(rooms.get(roomId).has(departingId), false);

  remaining.disconnect();
  await waitForCondition(() => !rooms.has(roomId));
});

test("WebRTC signaling is relayed only to another member of the same room", async () => {
  const sender = await connectClient();
  const outsideRoom = await connectClient();
  await emitWithAck(sender, "join-room", { roomId: "ROOM0005", userName: "Sky" });
  await emitWithAck(outsideRoom, "join-room", { roomId: "ROOM0006", userName: "Lee" });

  let receivedOffer = false;
  outsideRoom.on("offer", () => { receivedOffer = true; });
  sender.emit("offer", {
    to: outsideRoom.id,
    offer: { type: "offer", sdp: "test-sdp" },
  });
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(receivedOffer, false);
});

const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");

const screenshots = path.resolve(__dirname, "../../docs/screenshots");

test.beforeAll(() => {
  fs.mkdirSync(screenshots, { recursive: true });
});

test("a visitor can create and enter a meeting", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".hero-title")).toHaveCSS("opacity", "1");
  await expect(page.locator(".meeting-showcase")).toHaveCSS("opacity", "1");
  const heroColumns = await page.evaluate(() => ({
    contentRight: document.querySelector(".hero-content").getBoundingClientRect().right,
    previewLeft: document.querySelector(".meeting-showcase").getBoundingClientRect().left,
  }));
  expect(heroColumns.contentRight).toBeLessThan(heroColumns.previewLeft);
  await page.screenshot({ path: path.join(screenshots, "nexmeet-home.png"), fullPage: true });

  await page.locator("#createUserName").fill("Taylor Reed");
  await page.locator("#createRoomBtn").click();
  await page.waitForURL(/\/room\/[A-Z0-9]{8}$/);

  await expect(page).toHaveTitle(/NexMeet/);
  await expect(page.locator("#roomCodeDisplay")).toHaveText(/[A-Z0-9]{8}/);
  await expect(page.locator("#participantCount")).toContainText("1");
  await expect(page.locator("#localTile")).toBeVisible();
  const controlBounds = await page.evaluate(() => {
    const bounds = (selector) => {
      const { left, right } = document.querySelector(selector).getBoundingClientRect();
      return { left, right };
    };
    return {
      left: bounds(".controls-left"),
      center: bounds(".controls-center"),
      right: bounds(".controls-right"),
    };
  });
  expect(controlBounds.left.right).toBeLessThan(controlBounds.center.left);
  expect(controlBounds.center.right).toBeLessThan(controlBounds.right.left);
  await page.locator("#toggleVideoBtn").click();
  await expect(page.locator("#localNoVideo")).toBeVisible();
  await page.screenshot({ path: path.join(screenshots, "meeting-desktop.png") });
});

test("two browsers join the same room without duplicate participant tiles", async ({ page, browser }) => {
  await page.goto("/");
  await page.locator("#createUserName").fill("Host Person");
  await page.locator("#createRoomBtn").click();
  await page.waitForURL(/\/room\/[A-Z0-9]{8}$/);
  await expect(page.locator("#roomCodeDisplay")).toHaveText(/^[A-Z0-9]{8}$/);

  const roomId = await page.locator("#roomCodeDisplay").textContent();
  const guestContext = await browser.newContext({
    baseURL: new URL(page.url()).origin,
    permissions: ["camera", "microphone"],
  });
  const guestPage = await guestContext.newPage();

  await guestPage.goto("/");
  await guestPage.locator("#joinUserName").fill("Guest Person");
  await guestPage.locator("#roomCodeInput").fill(roomId);
  await guestPage.locator("#joinRoomBtn").click();
  await guestPage.waitForURL(/\/room\/[A-Z0-9]{8}$/);
  await expect(page.locator("#roomCodeDisplay")).toHaveText(roomId);
  await expect(guestPage.locator("#roomCodeDisplay")).toHaveText(roomId);
  await expect(page.locator("#participantCount")).toContainText("2");
  await expect(page.locator(".video-tile")).toHaveCount(2);
  await expect(guestPage.locator("#participantCount")).toContainText("2");
  await expect(guestPage.locator(".video-tile")).toHaveCount(2);

  await guestContext.close();
});

test("video preference is kept while camera access is pending", async ({ page }) => {
  await page.addInitScript(() => {
    const getUserMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = (constraints) => new Promise((resolve, reject) => {
      setTimeout(() => getUserMedia(constraints).then(resolve, reject), 1000);
    });
  });

  await page.goto("/");
  await page.locator("#createUserName").fill("Early Guest");
  await page.locator("#createRoomBtn").click();
  await page.waitForURL(/\/room\/[A-Z0-9]{8}$/);
  const roomId = new URL(page.url()).pathname.split("/").pop();
  await expect(page.locator("#roomCodeDisplay")).toHaveText(roomId);

  await page.locator("#toggleVideoBtn").click();
  await expect(page.locator("#toggleVideoBtn span")).toHaveText("Start Video");
  await expect(page.locator("#localNoVideo")).toBeVisible();
  await expect(page.locator("#toast")).toHaveText("Camera & microphone ready");
  await expect(page.locator("#toggleVideoBtn span")).toHaveText("Start Video");
  const cameraEnabled = await page.locator("#localVideo").evaluate((video) =>
    video.srcObject.getVideoTracks().some((track) => track.enabled)
  );
  expect(cameraEnabled).toBe(false);
});

test("the mobile meeting keeps call controls and the chat drawer accessible", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.locator("#createUserName").fill("Mobile Guest");
  await page.locator("#createRoomBtn").click();
  await page.waitForURL(/\/room\/[A-Z0-9]{8}$/);

  await expect(page.locator("#toggleAudioBtn")).toBeVisible();
  await expect(page.locator("#toggleVideoBtn")).toBeVisible();
  await expect(page.locator("#leaveBtn")).toBeVisible();

  const hasHorizontalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth
  );
  expect(hasHorizontalOverflow).toBe(false);

  await page.locator("#sidebarToggleBtn").click();
  await expect(page.locator("#sidebar")).not.toHaveClass(/collapsed/);
  await expect(page.locator("#sidebar")).toHaveCSS("display", "flex");
  await expect(page.locator("#sidebar")).toHaveCSS("position", "fixed");
  await expect.poll(() => page.locator("#sidebar").evaluate(
    (element) => element.getBoundingClientRect().width
  )).toBeGreaterThan(300);
  await expect(page.locator("#chatInput")).toBeVisible();
  const drawerOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth
  );
  expect(drawerOverflow).toBe(false);
  await page.locator("#toggleVideoBtn").click();
  await expect(page.locator("#localNoVideo")).toBeVisible();
  await page.screenshot({ path: path.join(screenshots, "meeting-mobile.png") });
});

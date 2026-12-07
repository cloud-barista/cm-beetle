#!/usr/bin/env node

/**
 * Beetle UX Lab Automated Demo Video Recorder (Playwright)
 *
 * Records a 1080p walkthrough of Beetle UX Lab with a visible virtual cursor
 * and click ripple, then converts the recorded .webm into an .mp4 via ffmpeg.
 *
 * Usage:
 *   npm run demo:record
 *   node scripts/record-demo.mjs http://localhost:3000 --no-mp4
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const cliUrl = process.argv.slice(2).find((arg) => !arg.startsWith('--'));
const skipMp4 = process.argv.includes('--no-mp4');

const BASE_URL = cliUrl || process.env.DEMO_BASE_URL || 'http://localhost:3000';
const OUTPUT_DIR =
  process.env.DEMO_OUTPUT_DIR || path.resolve(__dirname, '../demo-videos');
const DEMO_NAME = process.env.DEMO_NAME || 'beetle-ux-lab-demo';
const WIDTH = Number(process.env.DEMO_WIDTH || 1920);
const HEIGHT = Number(process.env.DEMO_HEIGHT || 1080);

function pause(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function moveAndClick(page, locator, pauseAfterMs = 1200) {
  await locator.waitFor({ state: 'visible', timeout: 15000 });
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  if (box) {
    const targetX = box.x + box.width / 2;
    const targetY = box.y + box.height / 2;
    await page.mouse.move(targetX, targetY, { steps: 18 });
    await pause(250);
    await page.mouse.click(targetX, targetY);
  } else {
    await locator.click();
  }
  await pause(pauseAfterMs);
}

async function smoothScroll(page, deltaY, steps = 8, stepDelayMs = 120) {
  const stepSize = deltaY / steps;
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, stepSize);
    await pause(stepDelayMs);
  }
}

function convertWebmToMp4(webmPath, mp4Path) {
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-i',
      webmPath,
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      mp4Path,
    ],
    { stdio: 'pipe' },
  );
}

async function injectDemoCursor(context) {
  await context.addInitScript(() => {
    const installCursor = () => {
      if (document.getElementById('beetle-demo-cursor')) return;

      const style = document.createElement('style');
      style.textContent = `
        #beetle-demo-cursor {
          position: fixed;
          top: -40px;
          left: -40px;
          width: 22px;
          height: 22px;
          margin: -11px 0 0 -11px;
          border: 2.5px solid #10b981;
          background: rgba(16, 185, 129, 0.22);
          border-radius: 9999px;
          pointer-events: none;
          z-index: 2147483647;
          transition: transform 80ms ease-out;
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
        }
        #beetle-demo-cursor.clicking {
          transform: scale(0.75);
          background: rgba(20, 184, 166, 0.45);
        }
        .beetle-demo-ripple {
          position: fixed;
          width: 14px;
          height: 14px;
          margin: -7px 0 0 -7px;
          border: 2px solid #14b8a6;
          border-radius: 9999px;
          pointer-events: none;
          z-index: 2147483646;
          animation: beetle-ripple 480ms ease-out forwards;
        }
        @keyframes beetle-ripple {
          from {
            opacity: 0.9;
            transform: scale(1);
          }
          to {
            opacity: 0;
            transform: scale(3.2);
          }
        }
      `;
      document.head.appendChild(style);

      const cursor = document.createElement('div');
      cursor.id = 'beetle-demo-cursor';
      document.body.appendChild(cursor);

      window.addEventListener(
        'mousemove',
        (event) => {
          cursor.style.left = `${event.clientX}px`;
          cursor.style.top = `${event.clientY}px`;
        },
        { passive: true },
      );

      window.addEventListener(
        'mousedown',
        (event) => {
          cursor.classList.add('clicking');
          const ripple = document.createElement('div');
          ripple.className = 'beetle-demo-ripple';
          ripple.style.left = `${event.clientX}px`;
          ripple.style.top = `${event.clientY}px`;
          document.body.appendChild(ripple);
          setTimeout(() => ripple.remove(), 500);
        },
        { passive: true },
      );

      window.addEventListener(
        'mouseup',
        () => {
          cursor.classList.remove('clicking');
        },
        { passive: true },
      );
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', installCursor);
    } else {
      installCursor();
    }
  });
}

async function runScenario(page) {
  console.log(`Navigating to ${BASE_URL}...`);
  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.getByText('Beetle UX Lab').first().waitFor({ state: 'visible', timeout: 20000 });
  await pause(900);

  // 1. Load sample source infra and showcase 1. Source Analysis
  const loadSampleBtn = page.getByRole('button', { name: /Load Sample Infra/i }).first();
  await moveAndClick(page, loadSampleBtn, 1400);
  await smoothScroll(page, 520, 6, 90);
  await pause(900);
  await smoothScroll(page, -520, 6, 80);
  await pause(500);

  // 2. Navigate to 2. Migration Planning
  const planningBtn = page.locator('nav button').filter({ hasText: '2. Migration Planning' }).first();
  await moveAndClick(page, planningBtn, 1400);
  await smoothScroll(page, 520, 6, 90);
  await pause(900);
  await smoothScroll(page, -520, 6, 80);
  await pause(500);

  // 3. Navigate to 3. Target Cloud Optimizer
  const optimizerBtn = page.locator('nav button').filter({ hasText: '3. Target Cloud Optimizer' }).first();
  await moveAndClick(page, optimizerBtn, 1500);
  await smoothScroll(page, 560, 6, 90);
  await pause(900);
  await smoothScroll(page, -560, 6, 80);
  await pause(500);

  // 4. Navigate to 4. Migration Execution
  const migrationBtn = page.locator('nav button').filter({ hasText: '4. Migration Execution' }).first();
  await moveAndClick(page, migrationBtn, 1400);

  // 5. Navigate to Overview and scroll through Lineage and Topology
  const overviewBtn = page.locator('nav button').filter({ hasText: 'Overview' }).first();
  await moveAndClick(page, overviewBtn, 1800);
  await smoothScroll(page, 640, 7, 90);
  await pause(1100);
  await smoothScroll(page, 640, 7, 90);
  await pause(1100);
  await smoothScroll(page, -1280, 8, 80);
  await pause(600);

  // 6. Navigate to Object Storage
  const storageBtn = page.locator('nav button').filter({ hasText: 'Object Storage' }).first();
  await moveAndClick(page, storageBtn, 1400);

  // 7. Navigate to Data
  const dataBtn = page.locator('nav button').filter({ hasText: 'Data' }).first();
  await moveAndClick(page, dataBtn, 1400);

  // 8. Return to Overview for a clean closing frame
  await moveAndClick(page, overviewBtn, 1200);
}

async function main() {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const tempVideoDir = fs.mkdtempSync(path.join(OUTPUT_DIR, '.tmp-'));

  let browser;
  let recordedVideoPath = '';

  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({
      viewport: { width: WIDTH, height: HEIGHT },
      recordVideo: {
        dir: tempVideoDir,
        size: { width: WIDTH, height: HEIGHT },
      },
    });

    await injectDemoCursor(context);
    const page = await context.newPage();

    await runScenario(page);

    const video = page.video();
    await context.close();
    if (video) {
      recordedVideoPath = await video.path();
    }
  } finally {
    if (browser) {
      await browser.close();
    }
  }

  if (!recordedVideoPath || !fs.existsSync(recordedVideoPath)) {
    fs.rmSync(tempVideoDir, { recursive: true, force: true });
    throw new Error('Playwright did not produce a video file.');
  }

  const webmTarget = path.join(OUTPUT_DIR, `${DEMO_NAME}.webm`);
  const mp4Target = path.join(OUTPUT_DIR, `${DEMO_NAME}.mp4`);

  fs.copyFileSync(recordedVideoPath, webmTarget);
  fs.rmSync(tempVideoDir, { recursive: true, force: true });

  let finalPath = webmTarget;
  if (!skipMp4) {
    try {
      convertWebmToMp4(webmTarget, mp4Target);
      fs.unlinkSync(webmTarget);
      finalPath = mp4Target;
    } catch (err) {
      console.warn(`ffmpeg conversion failed (${err.message}); kept ${webmTarget}`);
    }
  }

  const stats = fs.statSync(finalPath);
  const sizeKb = (stats.size / 1024).toFixed(1);
  console.log(`Demo video saved: ${finalPath} (${sizeKb} KB)`);
}

main().catch((err) => {
  console.error('Demo recording failed:', err);
  process.exit(1);
});

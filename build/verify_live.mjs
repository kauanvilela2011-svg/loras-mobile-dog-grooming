import puppeteer from "puppeteer-core";

// Run against the published page from GitHub Actions (see .github/workflows/verify.yml).

const URL = "https://kauanvilela2011-svg.github.io/loras-mobile-dog-grooming/";
const chromePath = process.env.CHROME_PATH || "/usr/bin/google-chrome";

const browser = await puppeteer.launch({
  executablePath: chromePath,
  headless: true,
  args: [
    "--no-sandbox",
    "--disable-setuid-sandbox",
    "--disable-dev-shm-usage",
    "--disable-gpu",
    "--autoplay-policy=no-user-gesture-required",
  ],
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const results = {};

try {
  // ---------- Desktop ----------
  const desktop = await browser.newPage();
  await desktop.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
  const consoleErrors = [];
  desktop.on("pageerror", (error) => consoleErrors.push(String(error)));
  await desktop.goto(`${URL}?verify=${Date.now()}`, { waitUntil: "domcontentloaded", timeout: 90000 });
  await desktop.waitForFunction(
    () => {
      const v = document.getElementById("heroVideo");
      return v && v.readyState >= 2 && v.videoWidth > 0;
    },
    { timeout: 45000 }
  );
  await sleep(2200);

  const desktopState = await desktop.evaluate(async () => {
    const v = document.getElementById("heroVideo");
    const media = document.querySelector(".hero__media");
    const bubbles = document.querySelector(".hero__bubbles");
    const start = {
      video: {
        currentSrc: v.currentSrc,
        width: v.videoWidth,
        height: v.videoHeight,
        duration: v.duration,
        loop: v.loop,
        muted: v.muted,
        paused: v.paused,
        readyState: v.readyState,
        currentTime: v.currentTime,
      },
      mediaTransform: media.style.transform,
      bubblesTransform: bubbles.style.transform,
    };

    document.documentElement.style.scrollBehavior = "auto";
    window.scrollTo({ top: 720, behavior: "instant" });
    window.dispatchEvent(new Event("scroll"));
    await new Promise((resolve) => setTimeout(resolve, 900));

    const nav = performance.getEntriesByType("navigation")[0];
    const videoEntry = performance
      .getEntriesByType("resource")
      .find((entry) => entry.name.includes("hero.mp4"));
    const aboutEntry = performance
      .getEntriesByType("resource")
      .find((entry) => entry.name.includes("hero-720.mp4"));

    return {
      ...start,
      afterScroll: {
        y: window.scrollY,
        mediaTransform: media.style.transform,
        bubblesTransform: bubbles.style.transform,
      },
      links: {
        tel: document.querySelectorAll('a[href^="tel:"]').length,
        maps: document.querySelectorAll('a[href*="google.com/maps"]').length,
        telTargets: [...new Set([...document.querySelectorAll('a[href^="tel:"]')].map((a) => a.getAttribute("href")))],
      },
      meta: {
        canonical: document.querySelector('link[rel="canonical"]')?.href,
        ogImage: document.querySelector('meta[property="og:image"]')?.content,
        title: document.title,
        h1: document.querySelectorAll("h1").length,
      },
      navigation: nav
        ? {
            domContentLoaded: Math.round(nav.domContentLoadedEventEnd),
            load: Math.round(nav.loadEventEnd),
            transferKB: Math.round(nav.transferSize / 1024),
          }
        : null,
      videoTransferKB: videoEntry ? Math.round(videoEntry.transferSize / 1024) : null,
      mobileVariantLoadedOnDesktop: aboutEntry ? true : false,
    };
  });

  console.log("desktop state", JSON.stringify(desktopState, null, 2));

  if (desktopState.video.width !== 1920 || desktopState.video.height !== 1080) {
    throw new Error(`Desktop hero is ${desktopState.video.width}x${desktopState.video.height}, expected 1920x1080`);
  }
  if (desktopState.video.paused) throw new Error("Desktop hero film did not autoplay");
  if (desktopState.video.currentTime < 0.5) throw new Error("Desktop hero film currentTime did not advance");
  if (!desktopState.video.loop || !desktopState.video.muted) throw new Error("Desktop hero film is not muted + looping");
  if (
    desktopState.afterScroll.mediaTransform === desktopState.mediaTransform ||
    desktopState.afterScroll.mediaTransform === "translate3d(0px, 0px, 0px)"
  ) {
    throw new Error("Hero parallax transform did not move on scroll");
  }
  if (desktopState.links.tel < 1 || desktopState.links.maps < 1) throw new Error("Phone or maps link missing");
  if (desktopState.meta.h1 !== 1) throw new Error("Expected exactly one h1");

  // Wait past the 12s loop point and confirm it wrapped.
  await sleep(13500);
  const loopState = await desktop.evaluate(() => {
    const v = document.getElementById("heroVideo");
    return { currentTime: v.currentTime, paused: v.paused, ended: v.ended, readyState: v.readyState };
  });
  if (loopState.paused || loopState.ended) throw new Error("Desktop hero paused or ended instead of looping");
  if (loopState.currentTime > 5) throw new Error(`Loop did not wrap as expected (currentTime ${loopState.currentTime})`);
  desktopState.afterLoop = loopState;
  results.desktop = desktopState;
  results.desktop.consoleErrors = consoleErrors;

  // ---------- Mobile ----------
  const mobile = await browser.newPage();
  await mobile.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await mobile.goto(`${URL}?verifyMobile=${Date.now()}`, { waitUntil: "domcontentloaded", timeout: 90000 });
  await mobile.waitForFunction(
    () => {
      const v = document.getElementById("heroVideo");
      return v && v.readyState >= 2 && v.videoWidth > 0;
    },
    { timeout: 45000 }
  );
  await sleep(2200);
  const mobileState = await mobile.evaluate(async () => {
    const v = document.getElementById("heroVideo");
    const header = document.getElementById("nav");
    const navEntry = performance.getEntriesByType("navigation")[0];
    const videoEntry = performance
      .getEntriesByType("resource")
      .find((entry) => entry.name.includes("hero-720.mp4"));
    const state = {
      video: {
        currentSrc: v.currentSrc,
        width: v.videoWidth,
        height: v.videoHeight,
        duration: v.duration,
        loop: v.loop,
        muted: v.muted,
        paused: v.paused,
        currentTime: v.currentTime,
      },
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      brandSubDisplay: getComputedStyle(document.querySelector(".brand__sub")).display,
      navigation: navEntry
        ? {
            domContentLoaded: Math.round(navEntry.domContentLoadedEventEnd),
            load: Math.round(navEntry.loadEventEnd),
            transferKB: Math.round(navEntry.transferSize / 1024),
          }
        : null,
      videoTransferKB: videoEntry ? Math.round(videoEntry.transferSize / 1024) : null,
    };

    document.documentElement.style.scrollBehavior = "auto";
    const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

    window.scrollTo({ top: 1200, behavior: "instant" });
    window.dispatchEvent(new Event("scroll"));
    await pause(650);
    state.navHiddenAfterDown = header.classList.contains("is-hidden");

    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
    window.dispatchEvent(new Event("scroll"));
    await pause(650);
    state.navHiddenAtFooter = header.classList.contains("is-hidden");
    state.footerTopClear = document.querySelector(".foot").getBoundingClientRect().top < window.innerHeight;

    window.scrollTo({ top: document.documentElement.scrollHeight - 900, behavior: "instant" });
    window.dispatchEvent(new Event("scroll"));
    await pause(650);
    state.navShownAfterUp = !header.classList.contains("is-hidden");

    return state;
  });

  if (mobileState.video.width !== 1280 || mobileState.video.height !== 720) {
    throw new Error(`Mobile hero is ${mobileState.video.width}x${mobileState.video.height}, expected 1280x720`);
  }
  if (!mobileState.video.currentSrc.includes("hero-720.mp4")) {
    throw new Error(`Mobile hero loaded ${mobileState.video.currentSrc}`);
  }
  if (mobileState.video.paused) throw new Error("Mobile hero film did not autoplay");
  if (mobileState.scrollWidth > mobileState.innerWidth + 1) throw new Error("Mobile page has horizontal overflow");
  if (mobileState.brandSubDisplay === "none") throw new Error("Mobile header hides the business descriptor");
  if (!mobileState.navHiddenAfterDown) throw new Error("Mobile header did not step out of the way on scroll down");
  if (!mobileState.navHiddenAtFooter) throw new Error("Mobile header still covers the footer at the bottom");
  if (!mobileState.navShownAfterUp) throw new Error("Mobile header did not return on scroll up");
  results.mobile = mobileState;

  console.log(JSON.stringify(results, null, 2));
  console.log("LIVE SITE VERIFIED");
} finally {
  await browser.close();
}

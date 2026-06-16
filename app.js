const root = document.querySelector(".gift");
const opening = document.querySelector("[data-opening]");
const slides = [...document.querySelectorAll(".slide")];
const imageSlides = slides.filter((slide) => slide.tagName === "IMG");
const dots = [...document.querySelectorAll(".progress span")];
const replay = document.querySelector("[data-replay]");
const startButton = document.querySelector("[data-start]");
const startLabel = document.querySelector("[data-start-label]");

const imageIntervalMs = 2160;
let index = 0;
let timer = null;
let progressFrame = null;
let playGuard = null;
let startX = 0;
let startY = 0;
let started = false;
let assetsReady = false;

function setStartLoading(isLoading) {
  root.classList.toggle("loading", isLoading);
  startButton.disabled = isLoading;
  startLabel.textContent = isLoading ? "加载中..." : "轻触开始";
}

function waitForImage(img) {
  if (img.complete && img.naturalWidth > 0) return Promise.resolve();

  return new Promise((resolve, reject) => {
    img.addEventListener("load", resolve, { once: true });
    img.addEventListener("error", reject, { once: true });
  });
}

function waitForVideo(video) {
  if (video.readyState >= 3) return Promise.resolve();

  return new Promise((resolve, reject) => {
    video.addEventListener("canplaythrough", resolve, { once: true });
    video.addEventListener("canplay", resolve, { once: true });
    video.addEventListener("error", reject, { once: true });
    video.load();
  });
}

async function prepareAssets() {
  setStartLoading(true);

  try {
    await Promise.all([
      waitForVideo(opening),
      ...imageSlides.map(waitForImage),
    ]);
    assetsReady = true;
    setStartLoading(false);
  } catch {
    startLabel.textContent = "加载失败";
  }
}

function clearTimers() {
  if (timer) window.clearTimeout(timer);
  if (progressFrame) window.cancelAnimationFrame(progressFrame);
  if (playGuard) window.clearTimeout(playGuard);
  timer = null;
  progressFrame = null;
  playGuard = null;
}

function markProgress() {
  root.style.setProperty("--progress-duration", `${imageIntervalMs}ms`);

  dots.forEach((dot, i) => {
    dot.classList.remove("active", "complete", "video-progress");
    dot.style.removeProperty("--video-fill");

    if (i < index) dot.classList.add("complete");
    if (i === index) {
      dot.classList.add("active");
      if (index === 0) dot.classList.add("video-progress");
      dot.offsetHeight;
    }
  });
}

function updateOpeningProgress() {
  if (index !== 0 || !started) return;

  const duration = Number.isFinite(opening.duration) && opening.duration > 0
    ? opening.duration
    : 0;
  const percent = duration > 0 ? Math.min(100, (opening.currentTime / duration) * 100) : 0;
  dots[0].style.setProperty("--video-fill", `${percent}%`);

  progressFrame = window.requestAnimationFrame(updateOpeningProgress);
}

function pauseOpening() {
  opening.pause();
}

function playOpening() {
  root.classList.remove("awaiting-start");
  root.classList.remove("opening-ready");
  opening.currentTime = 0;

  const playPromise = opening.play();
  if (playPromise) {
    playPromise.catch(() => {
      root.classList.add("awaiting-start");
    });
  }

  playGuard = window.setTimeout(() => {
    if (index === 0 && opening.paused && opening.currentTime < 0.15) {
      root.classList.add("awaiting-start");
    }
  }, 1800);
}

function finishOpening() {
  if (index !== 0 || !started) return;
  clearTimers();
  dots[0].style.setProperty("--video-fill", "100%");
  show(1, 1);
  startAuto();
}

function show(next, direction = 1) {
  const safeNext = Math.max(0, Math.min(slides.length - 1, next));

  slides.forEach((slide, i) => {
    slide.classList.remove("active", "out-left", "out-right");
    if (i === safeNext) slide.classList.add("active");
    if (i === index && i !== safeNext) {
      slide.classList.add(direction > 0 ? "out-left" : "out-right");
    }
  });

  index = safeNext;
  if (index === 0) {
    root.classList.remove("opening-ready");
  } else {
    root.classList.add("opening-ready");
    pauseOpening();
  }
  root.classList.toggle("finished", index === slides.length - 1 && started);
  markProgress();
}

function stopAuto() {
  clearTimers();
  pauseOpening();
}

function startAuto() {
  if (!assetsReady) return;

  stopAuto();
  started = true;
  root.classList.remove("finished");

  if (index === 0) {
    markProgress();
    playOpening();
    updateOpeningProgress();
    return;
  }

  timer = window.setTimeout(advance, imageIntervalMs);
}

function advance() {
  if (index >= slides.length - 1) {
    stopAuto();
    root.classList.add("finished");
    return;
  }

  show(index + 1, 1);
  startAuto();
}

function replayAll() {
  stopAuto();
  started = false;
  show(0);
  root.classList.add("awaiting-start");
  root.classList.remove("finished");
  opening.currentTime = 0;
}

function resumeOpeningFromTap() {
  if (index !== 0 || !assetsReady) return;
  startAuto();
}

window.addEventListener("touchstart", (event) => {
  startX = event.touches[0].clientX;
  startY = event.touches[0].clientY;
}, { passive: true });

window.addEventListener("touchend", (event) => {
  if (!started) return;

  const touch = event.changedTouches[0];
  const dx = touch.clientX - startX;
  const dy = touch.clientY - startY;
  if (Math.abs(dx) < 42 || Math.abs(dx) < Math.abs(dy)) return;

  stopAuto();
  show(index + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
  if (index < slides.length - 1) {
    startAuto();
  } else {
    root.classList.add("finished");
  }
});

replay.addEventListener("click", replayAll);
startButton.addEventListener("click", resumeOpeningFromTap);

opening.addEventListener("playing", () => {
  root.classList.add("opening-ready");
  if (playGuard) window.clearTimeout(playGuard);
  playGuard = null;
});

opening.addEventListener("ended", finishOpening);

show(0);
root.classList.add("awaiting-start");
prepareAssets();

// Third-party scripts (the Agoda and Klook widgets) load after the page
// has drawn, so the story, its photo and the menu appear first. Used by
// layout.js, app.js and post.js. Every function does nothing outside a browser,
// because the build also runs layout.js and app.js (in Node).

const inBrowser = typeof window !== "undefined" && typeof document !== "undefined" && typeof document.createElement === "function" && "IntersectionObserver" in window;

// Runs fn once: on the reader's first scroll, tap, click or key press, or a few
// seconds after the page has finished loading, whichever comes first.
const DELAY_AFTER_LOAD = 4000;
const pending = [];
let fired = false;
let armed = false;

function fire() {
  if (fired) return;
  fired = true;
  for (const evt of ["scroll", "pointerdown", "keydown", "touchstart"]) window.removeEventListener(evt, fire, { passive: true });
  pending.splice(0).forEach((fn) => {
    try {
      fn();
    } catch (e) {
      console.warn(e);
    }
  });
}

export function afterFirstInteraction(fn) {
  if (!inBrowser) return;
  if (fired) return void fn();
  pending.push(fn);
  if (armed) return;
  armed = true;
  for (const evt of ["scroll", "pointerdown", "keydown", "touchstart"]) window.addEventListener(evt, fire, { passive: true });
  const startTimer = () => setTimeout(fire, DELAY_AFTER_LOAD);
  if (document.readyState === "complete") startTimer();
  else window.addEventListener("load", startTimer, { once: true });
}

// Runs fn once the element is within about a screen of the viewport. The check
// waits a frame, so the element may be created and placed on the page first.
export function whenNear(el, fn, margin = "800px") {
  if (!inBrowser || !el) return;
  requestAnimationFrame(() => {
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          fn();
        }
      },
      { rootMargin: margin }
    );
    io.observe(el);
  });
}

// Ad and widget frames arrive without a title, which screen readers announce
// as an unnamed frame. Give each one a short name as it appears.
export function nameFrames() {
  if (!inBrowser || window.__rcFramesNamed) return;
  window.__rcFramesNamed = true;
  const label = (src) => {
    if (/agoda|tpemb|travelpayouts/i.test(src)) return "Hotel deals";
    if (/klook/i.test(src)) return "Tours and activities";
    if (/google|doubleclick|adtrafficquality/i.test(src)) return "Advertisement";
    return "Embedded content";
  };
  const fix = (root) => {
    root.querySelectorAll("iframe:not([title])").forEach((f) => f.setAttribute("title", label(f.src || "")));
  };
  new MutationObserver((records) => {
    for (const r of records) {
      for (const node of r.addedNodes) {
        if (node.nodeType !== 1) continue;
        if (node.tagName === "IFRAME") fix(node.parentNode || document);
        else if (node.querySelector) fix(node);
      }
    }
  }).observe(document.documentElement, { childList: true, subtree: true });
  fix(document);
}

// Sticky ad bar at the bottom of the screen (an "anchor" ad). The bar's
// background is see-through, so the story text behind it still shows; the ad
// itself stays fully visible, as AdSense requires. It loads after the reader's
// first scroll or tap, has a close button, stays closed for the rest of the
// visit once closed, and hides itself when Google has no ad to show.
// It uses its own AdSense unit (stickyAds-21Dec2026).
const ADSENSE_CLIENT = "ca-pub-4229724093840415";
const STICKY_AD_SLOT = "6881863144"; // stickyAds-21Dec2026
const STICKY_CLOSED_KEY = "rc-sticky-ad-closed";

export function stickyAd() {
  if (!inBrowser || window.__rcStickyAd) return;
  window.__rcStickyAd = true;
  try {
    if (sessionStorage.getItem(STICKY_CLOSED_KEY)) return;
  } catch (e) {}
  afterFirstInteraction(() => {
    const bar = document.createElement("div");
    bar.className = "sticky-ad";
    bar.setAttribute("role", "complementary");
    bar.setAttribute("aria-label", "Advertisement");
    bar.innerHTML = `
  <button class="sticky-ad__close" type="button" aria-label="Close ad">
    <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
  </button>
  <div class="sticky-ad__slot">
    <ins class="adsbygoogle sticky-ad__ins" data-ad-client="${ADSENSE_CLIENT}" data-ad-slot="${STICKY_AD_SLOT}"></ins>
  </div>`;
    document.body.appendChild(bar);
    document.body.classList.add("has-sticky-ad");

    const close = () => {
      bar.remove();
      document.body.classList.remove("has-sticky-ad");
    };
    bar.querySelector(".sticky-ad__close").addEventListener("click", () => {
      close();
      try {
        sessionStorage.setItem(STICKY_CLOSED_KEY, "1");
      } catch (e) {}
    });

    // No ad to show: take the empty bar away.
    const ins = bar.querySelector("ins");
    new MutationObserver(() => {
      if (ins.getAttribute("data-ad-status") === "unfilled") close();
    }).observe(ins, { attributes: true, attributeFilter: ["data-ad-status"] });

    // The AdSense library is already on the page; load it if it is not.
    if (!document.querySelector('script[src*="adsbygoogle.js"]')) {
      const s = document.createElement("script");
      s.async = true;
      s.crossOrigin = "anonymous";
      s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`;
      document.head.appendChild(s);
    }
    (window.adsbygoogle = window.adsbygoogle || []).push({});
  });
}

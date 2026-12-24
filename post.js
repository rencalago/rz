// Article pages (and the contact page): shared layout, labels, author/date,
// lazy-loaded images, the share bar and the comment form.
import { newPostTwo } from "./allPost.js";
import * as config from "./config.js";
import { registerLayout, currentSlug, escapeHtml as esc } from "./layout.js";
import { svgIcon } from "./icons.js";
import { headerSignupHtml } from "./article-header.js";

// Read the settings defensively: an old config.js (without these names) must
// never stop the page from loading. Comments simply stay off until it is updated.
const COMMENTS_ENDPOINT = (config.COMMENTS_ENDPOINT || "").trim();

registerLayout();

const newPost = newPostTwo;

// The file name of this page, e.g. "tops-cebu-look-out" (works with or without .html)
const slug = currentSlug();
const post = newPost.find((item) => item.link.replace("./", "") === slug);

articleEssential();
buildArticleHeader();
cleanOldSidebar();
improveImages();
setUpComments();
setUpShareBar();

// The title, author and date sit in a band right under the menu (above both
// the article and the sidebar). The build writes this band into the page HTML,
// so normally there is nothing to move here: moving it in the browser pushed
// the whole page down after it appeared (a big layout shift on phones). The
// code below is only a fallback for a page the build has not handled yet.
function buildArticleHeader() {
  if (document.querySelector(".article-header")) {
    if (post) loadGuidesSignup();
    return;
  }
  const title = document.querySelector(".mainPostTwo .title");
  const page = document.querySelector(".full-page");
  if (!title || !page) return;
  const band = document.createElement("div");
  band.className = "article-header";
  const inner = document.createElement("div");
  inner.className = "article-header__inner";
  // The build adds a breadcrumb trail inside the title block; when it is there
  // it replaces the category label, which says "Travel" on every post.
  if (post && !title.querySelector(".breadcrumbs")) {
    inner.insertAdjacentHTML(
      "beforeend",
      `<a class="kicker" href="./#cat=${encodeURIComponent(post.category)}">${esc(post.category)}</a>`
    );
  }
  inner.appendChild(title);
  if (post) {
    inner.classList.add("article-header--signup");
    inner.insertAdjacentHTML("beforeend", headerSignupHtml());
  }
  band.appendChild(inner);
  page.parentNode.insertBefore(band, page);
  if (post) loadGuidesSignup();
}

// Pages with an in-article guides box already load guides-signup.js (it runs
// after this module and wires up every form). Other articles get it here.
function loadGuidesSignup() {
  if (typeof window.rcBindGuidesForms === "function") return window.rcBindGuidesForms();
  if (document.querySelector('script[src*="guides-signup.js"]')) return;
  const s = document.createElement("script");
  s.src = "./guides-signup.js";
  s.defer = true;
  document.body.appendChild(s);
}

// Older pages have their own "Labels" box under the sidebar; the shared
// sidebar already includes "Browse by label", so remove the old one.
function cleanOldSidebar() {
  document.querySelectorAll(".sidebar > .topheader-container").forEach((box) => box.remove());
}

//author and datePublished (only for pages listed in allPost.js)
function articleEssential() {
  const postingMeta = document.querySelector(".posting-meta");
  if (!postingMeta || !post) return;
  // Keep the comment button the build wrote after the date.
  const commentsLink = postingMeta.querySelector(".meta-comments");
  postingMeta.innerHTML = `<p><span class="author">${svgIcon("solid/user")} ${esc(
    post.author
  )}</span><span class="postDate">${svgIcon("regular/clock")} ${esc(
    post.datePublished
  )}</span>${
    post.dateModified
      ? `<span class="postDate">${svgIcon("solid/rotate")} Updated ${esc(post.dateModified)}</span>`
      : ""
  }</p>`;
  if (commentsLink) postingMeta.querySelector("p").append(commentsLink);
}

// Photos in the article: load them lazily and make sure each has alt text.
function improveImages() {
  const heading = document.querySelector(".title h1");
  const fallbackAlt = heading ? heading.textContent.trim() : "";
  document.querySelectorAll(".full-content img").forEach(function (img) {
    img.loading = "lazy";
    img.decoding = "async";
    if (!img.getAttribute("alt")) img.alt = fallbackAlt;
  });
}

// COMMENTS
// The build writes approved comments and the form into the page as plain HTML
// (see _tools/build-site.mjs). This sends the form to the comments Google
// Apps Script and shows older comments on request.
function setUpComments() {
  const section = document.getElementById("comments");
  if (!section) return;

  const olderButton = section.querySelector("[data-comments-older]");
  if (olderButton) {
    olderButton.hidden = false;
    olderButton.addEventListener("click", () => {
      section.querySelectorAll(".comment[hidden]").forEach((li) => (li.hidden = false));
      olderButton.remove();
    });
  }

  // A link to one comment (#comment-abc123) may point at an older, hidden one.
  const target = window.location.hash.startsWith("#comment-") && document.getElementById(window.location.hash.slice(1));
  if (target && target.hidden) {
    section.querySelectorAll(".comment[hidden]").forEach((li) => (li.hidden = false));
    if (olderButton) olderButton.remove();
    target.scrollIntoView();
  }

  const form = section.querySelector(".comment-form");
  if (!form || !COMMENTS_ENDPOINT) return;
  const status = form.querySelector(".comment-form__status");
  const button = form.querySelector(".comment-form__submit");
  const openedAt = Date.now();

  const say = (text, kind) => {
    status.textContent = text;
    status.className = "comment-form__status" + (kind ? " is-" + kind : "");
  };

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const comment = form.comment.value.trim();
    const name = form.name.value.trim();
    const email = form.email.value.trim();
    if (comment.length < 2) {
      say("Please write your comment first.", "error");
      form.comment.focus();
      return;
    }
    if (!name) {
      say("Please add your name.", "error");
      form.name.focus();
      return;
    }
    if (email && !form.email.checkValidity()) {
      say("That email doesn't look right. You can also leave it empty.", "error");
      form.email.focus();
      return;
    }

    button.disabled = true;
    button.textContent = "Sending…";
    say("");
    const data = {
      post: form.dataset.post,
      name,
      email,
      comment,
      website: form.website.value,
      elapsed: String(Date.now() - openedAt),
      page: window.location.href,
    };
    try {
      // Apps Script does not send CORS headers, so the answer cannot be read;
      // a network failure still throws and is reported below.
      await fetch(COMMENTS_ENDPOINT, { method: "POST", mode: "no-cors", body: new URLSearchParams(data) });
      showPending(name, comment);
      form.reset();
      say("Thanks! Your comment will appear here once it has been approved.", "ok");
    } catch {
      say("Your comment could not be sent. Please check your connection and try again.", "error");
    } finally {
      button.disabled = false;
      button.textContent = "Post Comment";
    }
  });

  // Show the reader their own comment straight away, marked as waiting.
  function showPending(name, comment) {
    let list = section.querySelector(".comments__list");
    if (!list) {
      list = document.createElement("ol");
      list.className = "comments__list";
      const empty = section.querySelector(".comments__empty");
      if (empty) empty.replaceWith(list);
      else section.querySelector(".comments__heading").after(list);
    }
    const li = document.createElement("li");
    li.className = "comment comment--pending";
    const paragraphs = comment
      .split(/\n{2,}/)
      .map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`)
      .join("");
    li.innerHTML = `<p class="comment__head"><span class="comment__avatar" aria-hidden="true">${esc(name.charAt(0).toUpperCase())}</span><span class="comment__name">${esc(name)}</span><span class="comment__badge comment__badge--pending">Awaiting approval</span></p><div class="comment__body">${paragraphs}</div>`;
    list.appendChild(li);
  }
}

// The share bar the build writes under each article: the links work on their
// own; this adds "copy link" and, on phones, the system share sheet.
function setUpShareBar() {
  const bar = document.querySelector(".share-bar");
  if (!bar) return;
  const field = bar.querySelector(".share-bar__url");
  if (field) field.addEventListener("focus", () => field.select());

  const copy = bar.querySelector("[data-share-copy]");
  if (copy) {
    copy.hidden = false;
    copy.addEventListener("click", async () => {
      const url = copy.dataset.shareCopy;
      try {
        await navigator.clipboard.writeText(url);
      } catch {
        if (!field) return;
        field.select();
        document.execCommand("copy");
      }
      copy.classList.add("is-copied");
      copy.setAttribute("title", "Link copied");
      copy.setAttribute("aria-label", "Link copied");
      setTimeout(() => {
        copy.classList.remove("is-copied");
        copy.setAttribute("title", "Copy link");
        copy.setAttribute("aria-label", "Copy link");
      }, 2000);
    });
  }

  const native = bar.querySelector("[data-share-native]");
  if (native && navigator.share && window.matchMedia("(pointer: coarse)").matches) {
    native.hidden = false;
    native.addEventListener("click", () => {
      navigator
        .share({ title: post ? post.title : document.title, url: copy ? copy.dataset.shareCopy : location.href })
        .catch(() => {});
    });
  }

  // The comment button only makes sense when the comment box is on the page.
  const toComments = bar.querySelector(".share-bar__btn--comment");
  if (toComments && !document.getElementById("comments")) toComments.hidden = true;
}

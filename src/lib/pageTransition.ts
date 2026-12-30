"use client";

/**
 * iOS-style page transitions on top of the View Transitions API.
 *
 *  push  – going deeper (members → profile): the new screen slides in from the trailing edge while
 *          the old one recedes, shrinks and blurs, exactly like a UINavigationController push.
 *  pop   – going back up: the reverse.
 *  next / prev – switching tabs: a short directional slide with depth blur.
 *  zoom  – anything else (gate, about …): the new screen zooms out of the glass.
 *
 * Pages are transparent over the 3D world, so only <main> is animated; the world, the floating
 * nav and the corner tools stay live and still underneath / above it.
 */

type Router = { push: (href: string) => void; replace: (href: string) => void };
type Kind = "push" | "pop" | "next" | "prev" | "zoom";
type VTDocument = Document & { startViewTransition?: (cb: () => Promise<void>) => { finished: Promise<void> } };

const TABS = ["/", "/members", "/news", "/chat", "/streak", "/account", "/admin", "/gate"];

let router: Router | null = null;
let running = false;

export function registerRouter(r: Router) {
  router = r;
}

const within = (path: string, base: string) => path === base || path.startsWith(`${base}/`);
const depth = (path: string) => path.split("/").filter(Boolean).length;
const tabOf = (path: string) => (path === "/" ? 0 : TABS.findIndex((t, i) => i > 0 && within(path, t)));

function kindFor(from: string, to: string): Kind {
  if (from === "/gate" || to === "/gate") return "zoom";
  if (from !== "/" && to.startsWith(`${from}/`)) return "push";
  if (to !== "/" && from.startsWith(`${to}/`)) return "pop";
  const a = tabOf(from), b = tabOf(to);
  if (a >= 0 && b >= 0 && a !== b && depth(from) <= 1 && depth(to) <= 1) return b > a ? "next" : "prev";
  if (depth(to) > depth(from)) return "push";
  if (depth(to) < depth(from)) return "pop";
  return "zoom";
}

function reducedMotion() {
  return document.documentElement.dataset.motion === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches;
}

const currentMain = () => document.querySelector<HTMLElement>("main.page");

export function navigate(href: string, { replace = false, shared }: { replace?: boolean; shared?: HTMLElement | null } = {}) {
  if (!router) return void location.assign(href);
  const url = new URL(href, location.href);
  const target = url.pathname + url.search + url.hash;
  const r = router;
  const go = () => (replace ? r.replace(target) : r.push(target));
  const doc = document as VTDocument;
  const from = location.pathname;

  if (!doc.startViewTransition || running || reducedMotion() || url.pathname === from) return go();

  const root = document.documentElement;
  const kind = kindFor(from, url.pathname);
  const oldMain = currentMain();
  const oldTop = oldMain?.getBoundingClientRect().top ?? 0;
  if (shared) shared.style.viewTransitionName = "portrait";
  let returning: HTMLElement | null = null;

  root.dataset.vt = kind;
  running = true;

  const transition = doc.startViewTransition(() => new Promise<void>((resolve) => {
    const started = performance.now();
    go();
    const check = () => {
      const main = currentMain();
      const ready = location.pathname === url.pathname && main && main !== oldMain;
      if (!ready && performance.now() - started < 400) return void setTimeout(check, 16);
      // a short, bounded wait: prefetch makes this immediate, and a slow route never stalls the tap
      setTimeout(() => {
        const newTop = currentMain()?.getBoundingClientRect().top ?? 0;
        root.style.setProperty("--vt-dy", `${Math.round(oldTop - newTop)}px`);
        // coming back from a profile: the card we came from catches the portrait again
        if (kind === "pop" && !document.querySelector("[data-profile]")) {
          returning = document.querySelector<HTMLElement>(`a[href="${from}"] [data-portrait]`);
          if (returning) returning.style.viewTransitionName = "portrait";
        }
        resolve();
      }, 34);
    };
    check();
  }));

  transition.finished.finally(() => {
    delete root.dataset.vt;
    // Once a real transition has run, don't let the fallback pageRise animation start a second time.
    root.dataset.vtDone = "1";
    root.style.removeProperty("--vt-dy");
    if (shared?.isConnected) shared.style.viewTransitionName = "";
    if (returning) returning.style.viewTransitionName = "";
    running = false;
  });
}

/** Intercepts every internal link click so all navigation gets the same transition. */
export function installLinkTransitions() {
  const onClick = (e: MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const el = e.target as Element | null;
    const anchor = el?.closest?.("a[href]") as HTMLAnchorElement | null;
    if (!anchor || anchor.hasAttribute("download") || (anchor.target && anchor.target !== "_self")) return;
    // controls nested inside a link (play buttons, the golden 11 …) keep their own behaviour
    const control = el?.closest?.("button, [role='button'], input, select, textarea, label");
    if (control && anchor.contains(control)) return;
    const url = new URL(anchor.href, location.href);
    if (url.origin !== location.origin || url.pathname === location.pathname) return;
    e.preventDefault();
    e.stopPropagation();
    navigate(url.pathname + url.search + url.hash, { shared: anchor.querySelector<HTMLElement>("[data-portrait]") });
  };
  document.addEventListener("click", onClick, true);
  return () => document.removeEventListener("click", onClick, true);
}

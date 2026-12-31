"use client";

/**
 * Navigation stays on the Next.js router. The page owns one CSS entrance animation; there is
 * deliberately no View Transitions snapshot or global link interception on top of it.
 */
type Router = { push: (href: string) => void; replace: (href: string) => void };
export type PageMotion = "push" | "pop" | "tab" | "zoom";

const TABS = ["/", "/members", "/news", "/chat", "/streak", "/account", "/admin", "/gate"];
let router: Router | null = null;

export function registerRouter(r: Router) {
  router = r;
}

const within = (path: string, base: string) => path === base || path.startsWith(`${base}/`);
const depth = (path: string) => path.split("/").filter(Boolean).length;
const tabOf = (path: string) => (path === "/" ? 0 : TABS.findIndex((t, i) => i > 0 && within(path, t)));

export function motionFor(from: string, to: string): PageMotion {
  if (from === to) return "zoom";
  if (from === "/gate" || to === "/gate") return "zoom";
  if (from !== "/" && to.startsWith(`${from}/`)) return "push";
  if (to !== "/" && from.startsWith(`${to}/`)) return "pop";
  const a = tabOf(from), b = tabOf(to);
  if (a >= 0 && b >= 0 && a !== b && depth(from) <= 1 && depth(to) <= 1) {
    // Moving towards an earlier top-level tab reads as a back gesture, even when it was a tap.
    return b < a ? "pop" : "tab";
  }
  if (depth(to) > depth(from)) return "push";
  if (depth(to) < depth(from)) return "pop";
  return "zoom";
}

export function setPageMotion(from: string, to: string) {
  if (typeof document !== "undefined") document.documentElement.dataset.pageMotion = motionFor(from, to);
}

export function navigate(href: string, { replace = false }: { replace?: boolean } = {}) {
  const url = new URL(href, window.location.href);
  const target = url.pathname + url.search + url.hash;
  setPageMotion(window.location.pathname, url.pathname);
  if (!router) {
    window.location.assign(target);
    return;
  }
  if (replace) router.replace(target);
  else router.push(target);
}

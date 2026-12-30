"use client";

/**
 * Navigation stays on the Next.js router. The page itself owns one short CSS entrance animation;
 * there is deliberately no second View Transitions/snapshot animation on top of it.
 */
type Router = { push: (href: string) => void; replace: (href: string) => void };

let router: Router | null = null;

export function registerRouter(r: Router) {
  router = r;
}

export function navigate(href: string, { replace = false }: { replace?: boolean } = {}) {
  const url = new URL(href, window.location.href);
  const target = url.pathname + url.search + url.hash;
  if (!router) {
    window.location.assign(target);
    return;
  }
  if (replace) router.replace(target);
  else router.push(target);
}

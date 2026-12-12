// Ported from Sayari web (src/lib/translateGuard.ts, Nov 2026). PostHog, Dec 2026: the speaker app
// hit it too ("Failed to execute 'insertBefore' on 'Node'", campaign page).
//
// Browser page translation (Chrome's "Translate this page", Google Translate) swaps the text
// nodes React rendered for its own <font> elements. React then calls removeChild/insertBefore
// with a node that is no longer where it left it, the DOM throws NotFoundError, and the whole
// page falls over at the next click. Candidates with a French browser on the English test page
// hit exactly this (PostHog, Nov 2026: "Failed to execute 'insertBefore' on 'Node'", French
// browsers only, the test unusable). The usual workaround (facebook/react#11538): when the node
// is not a child any more, skip the DOM call instead of throwing. React's own state is
// unaffected; at worst a translated label shows stale text until the next render.

type NodeProto = {
  removeChild<T extends Node>(child: T): T;
  insertBefore<T extends Node>(node: T, ref: Node | null): T;
};

/** Installs the guard once. Returns false where there is no DOM (tests, server). */
export function installTranslateGuard(proto: NodeProto | undefined = typeof Node === "undefined" ? undefined : Node.prototype): boolean {
  if (!proto || (proto as { __translateGuard?: boolean }).__translateGuard) return false;
  const removeChild = proto.removeChild;
  const insertBefore = proto.insertBefore;
  proto.removeChild = function <T extends Node>(this: Node, child: T): T {
    if (child.parentNode !== this) return child;
    return removeChild.call(this, child) as T;
  };
  proto.insertBefore = function <T extends Node>(this: Node, node: T, ref: Node | null): T {
    if (ref && ref.parentNode !== this) return node;
    return insertBefore.call(this, node, ref) as T;
  };
  (proto as { __translateGuard?: boolean }).__translateGuard = true;
  return true;
}

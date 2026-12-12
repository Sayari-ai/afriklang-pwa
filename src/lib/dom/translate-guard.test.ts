import { describe, expect, it } from "vitest";
import { installTranslateGuard } from "./translate-guard";

/** A minimal stand-in for Node.prototype: real calls throw like the DOM does. */
function fakeProto() {
  const calls: string[] = [];
  const proto = {
    removeChild(this: unknown, child: { parentNode: unknown }) {
      if (child.parentNode !== this) throw new Error("NotFoundError");
      calls.push("remove");
      return child;
    },
    insertBefore(this: unknown, node: unknown, ref: { parentNode: unknown } | null) {
      if (ref && ref.parentNode !== this) throw new Error("NotFoundError");
      calls.push("insert");
      return node;
    },
  };
  return { proto, calls };
}

describe("installTranslateGuard", () => {
  it("skips the DOM call when translation moved the node, instead of throwing", () => {
    const { proto, calls } = fakeProto();
    expect(installTranslateGuard(proto as never)).toBe(true);
    const parent = Object.create(proto);
    const moved = { parentNode: Object.create(proto) };
    expect(parent.removeChild(moved)).toBe(moved);
    expect(parent.insertBefore({}, moved)).toBeDefined();
    expect(calls).toEqual([]);
  });
  it("still does the real call for a node that is where React left it", () => {
    const { proto, calls } = fakeProto();
    installTranslateGuard(proto as never);
    const parent = Object.create(proto);
    const child = { parentNode: parent };
    parent.removeChild(child);
    parent.insertBefore({}, child);
    parent.insertBefore({}, null);
    expect(calls).toEqual(["remove", "insert", "insert"]);
  });
  it("installs once, and not at all without a DOM", () => {
    const { proto } = fakeProto();
    expect(installTranslateGuard(proto as never)).toBe(true);
    expect(installTranslateGuard(proto as never)).toBe(false);
    expect(installTranslateGuard(undefined)).toBe(false);
  });
});

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  ARCH_REGISTRY,
  ARCH_STAMP_GROUPS,
  GROUP_LABELS,
  GROUP_ORDER,
  filterArchGroups,
  searchPlaceholder,
  stampMatches,
} from "./stamps.ts";

test("groups and the search placeholder come from the registry length", () => {
  const listed = ARCH_STAMP_GROUPS.flatMap((group) => group.items);
  assert.equal(listed.length, ARCH_REGISTRY.length);
  assert.equal(searchPlaceholder(), `Search ${ARCH_REGISTRY.length} components`);
  for (const group of ARCH_STAMP_GROUPS) {
    const fromRegistry = ARCH_REGISTRY.filter((stamp) => stamp.group === group.id);
    assert.equal(group.items.length, fromRegistry.length);
    assert.deepEqual(
      group.items.map((item) => item.label),
      fromRegistry.map((stamp) => stamp.name),
    );
  }
});

test("aliases cover a common name that is not the label", () => {
  const postgres = ARCH_REGISTRY.find((stamp) => stamp.id === "postgres");
  const orders = ARCH_REGISTRY.find((stamp) => stamp.id === "cart");
  assert.ok(postgres?.aliases?.includes("pg"));
  assert.ok(postgres?.aliases?.includes("postgresql"));
  assert.equal(orders?.name, "Orders");
  assert.ok(orders?.aliases?.includes("cart"));
  assert.ok(ARCH_REGISTRY.find((stamp) => stamp.id === "gateway")?.aliases?.includes("apigw"));
});

test("search matches name, then group, then alias, then subsequence", () => {
  const postgres = ARCH_REGISTRY.find((stamp) => stamp.id === "postgres");
  const balancer = ARCH_REGISTRY.find((stamp) => stamp.id === "loadBalancer");
  const stripe = ARCH_REGISTRY.find((stamp) => stamp.id === "stripe");
  assert.ok(postgres && balancer && stripe);
  assert.equal(stampMatches(postgres, ""), true);
  assert.equal(stampMatches(postgres, "post"), true);
  assert.equal(stampMatches(postgres, "PG"), true);
  assert.equal(stampMatches(postgres, "postgresql"), true);
  assert.equal(stampMatches(balancer, "lb"), true);
  assert.equal(stampMatches(balancer, "load"), true);
  assert.equal(stampMatches(stripe, "pay"), true);
  assert.equal(stampMatches(postgres, "zzzz"), false);
});

test("a query searches every group and drops the ones with no matches", () => {
  const found = filterArchGroups("lb", "database").flatMap((group) => group.items.map((item) => item.id));
  assert.ok(found.includes("loadBalancer"));
  assert.equal(found.includes("postgres"), false);
  assert.equal(filterArchGroups("zzzz").length, 0);
  assert.deepEqual(
    filterArchGroups("", "database").map((group) => group.id),
    ["database"],
  );
  assert.equal(filterArchGroups("").flatMap((group) => group.items).length, ARCH_REGISTRY.length);
  assert.equal(ARCH_STAMP_GROUPS.length > 0, true);
});

test("PROJECT.md lists each registry group in order", () => {
  const md = readFileSync(new URL("../../PROJECT.md", import.meta.url), "utf8");
  assert.match(md, new RegExp(`### Architecture stamps \\(${ARCH_REGISTRY.length}\\)`));
  for (const id of GROUP_ORDER) {
    const names = ARCH_REGISTRY.filter((stamp) => stamp.group === id)
      .map((stamp) => stamp.name)
      .join(", ");
    assert.ok(md.includes(`| **${GROUP_LABELS[id]}** | ${names} |`), `${GROUP_LABELS[id]} drifted from the registry`);
  }
});

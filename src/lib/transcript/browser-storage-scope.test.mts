import assert from "node:assert/strict";
import { test } from "node:test";

const scopeModule = "./browser-storage-scope.ts";
const {
  accountScopedStorageName,
  markActiveStorageScope,
  resolveActiveStorageScope,
} = await import(scopeModule);

test("creates distinct browser storage namespaces for each account", () => {
  assert.notEqual(
    accountScopedStorageName("shield-projects", "account-a"),
    accountScopedStorageName("shield-projects", "account-b"),
  );
});

test("rejects browser storage without an authenticated account", () => {
  assert.throws(
    () => accountScopedStorageName("shield-projects", "  "),
    /authenticated account/i,
  );
});

test("does not reuse another account's active browser scope", () => {
  const values = new Map<string, string>();
  const storageDescriptor = Object.getOwnPropertyDescriptor(
    globalThis,
    "sessionStorage",
  );
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    },
  });

  try {
    markActiveStorageScope("account-a");
    assert.equal(resolveActiveStorageScope("account-b"), "account-b");
  } finally {
    if (storageDescriptor) {
      Object.defineProperty(globalThis, "sessionStorage", storageDescriptor);
    } else {
      Reflect.deleteProperty(globalThis, "sessionStorage");
    }
  }
});

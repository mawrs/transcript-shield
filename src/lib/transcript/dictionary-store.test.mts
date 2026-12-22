import assert from "node:assert/strict";
import test from "node:test";

class MemoryStorage {
  private values = new Map<string, string>();

  getItem(key: string) {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string) {
    this.values.set(key, value);
  }

  removeItem(key: string) {
    this.values.delete(key);
  }
}

test("materializes legacy Study inheritance but keeps cleared Studies empty", async () => {
  const storage = new MemoryStorage();
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {},
  });
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: storage,
  });
  const dictionary = await import("./dictionary-store.ts");
  assert.equal(
    dictionary.saveWorkspaceDictionary("account-1", [
      { term: "Peridot", heard: "pair a dot", enabled: true },
    ]),
    true,
  );

  assert.deepEqual(
    dictionary.loadStudyDictionary("account-1", "legacy-study"),
    [{ term: "Peridot", heard: "pair a dot", enabled: true }],
  );
  dictionary.clearStudyDictionary("account-1", "new-study");
  assert.deepEqual(
    dictionary.loadDictionaryForProject("account-1", "new-study"),
    [],
  );
  assert.deepEqual(
    dictionary.loadDictionaryForProject("account-1", "unsorted"),
    [{ term: "Peridot", heard: "pair a dot", enabled: true }],
  );

  Reflect.deleteProperty(globalThis, "window");
  Reflect.deleteProperty(globalThis, "localStorage");
});

test("starts new users with an empty global dictionary", async () => {
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {},
  });
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: new MemoryStorage(),
  });
  const dictionary = await import("./dictionary-store.ts");

  assert.deepEqual(dictionary.loadWorkspaceDictionary("account-2"), []);
  assert.deepEqual(dictionary.resetWorkspaceDictionary("account-2"), []);

  Reflect.deleteProperty(globalThis, "window");
  Reflect.deleteProperty(globalThis, "localStorage");
});

test("reports failed dictionary writes", async () => {
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {},
  });
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: () => null,
      setItem: () => {
        throw new DOMException("Blocked", "QuotaExceededError");
      },
    },
  });
  const dictionary = await import("./dictionary-store.ts");

  assert.equal(
    dictionary.saveStudyDictionary("account-1", "study-1", [
      { term: "Peridot", heard: "pair a dot", enabled: true },
    ]),
    false,
  );

  Reflect.deleteProperty(globalThis, "window");
  Reflect.deleteProperty(globalThis, "localStorage");
});

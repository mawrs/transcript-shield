const ACCOUNT_NAMESPACE = "account";
const GUEST_SCOPE_KEY = "shield:guest-storage-scope";
const GUEST_SCOPE_PREFIX = "guest-";
const ACTIVE_SCOPE_KEY = "shield:active-storage-scope";

function normalizedAccountId(accountId: string): string {
  const normalized = accountId.trim();
  if (!normalized) {
    throw new Error("An authenticated account is required for browser storage");
  }
  return normalized;
}

export function accountScopedStorageName(
  baseName: string,
  accountId: string,
): string {
  return `${baseName}:${ACCOUNT_NAMESPACE}:${encodeURIComponent(
    normalizedAccountId(accountId),
  )}`;
}

export function getOrCreateGuestStorageScope(): string {
  if (typeof window === "undefined") {
    throw new Error("Guest browser storage is only available in the browser");
  }

  const existing = sessionStorage.getItem(GUEST_SCOPE_KEY);
  if (existing?.startsWith(GUEST_SCOPE_PREFIX)) return existing;

  const scope = `${GUEST_SCOPE_PREFIX}${crypto.randomUUID()}`;
  sessionStorage.setItem(GUEST_SCOPE_KEY, scope);
  return scope;
}

export function markActiveStorageScope(storageScopeId: string): void {
  sessionStorage.setItem(ACTIVE_SCOPE_KEY, normalizedAccountId(storageScopeId));
}

export function resolveActiveStorageScope(
  authenticatedAccountId: string | null,
): string {
  const activeScope = sessionStorage.getItem(ACTIVE_SCOPE_KEY);
  if (
    activeScope &&
    (activeScope === authenticatedAccountId ||
      activeScope.startsWith(GUEST_SCOPE_PREFIX))
  ) {
    return activeScope;
  }
  return authenticatedAccountId ?? getOrCreateGuestStorageScope();
}

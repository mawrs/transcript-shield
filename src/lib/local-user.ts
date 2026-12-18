export type User = {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
};

export const LOCAL_USER: User = { id: "local" };

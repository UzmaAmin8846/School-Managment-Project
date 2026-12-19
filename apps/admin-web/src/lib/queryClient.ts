import { QueryClient } from "@tanstack/react-query";
import { isPermanentError } from "./errors";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: true,
      retry: (failureCount, error) => !isPermanentError(error) && failureCount < 2,
    },
    mutations: { retry: false },
  },
});

/** Central place for cache keys so modules can invalidate precisely. */
export const qk = {
  overview: { counts: () => ["overview", "counts"] as const, activity: () => ["overview", "activity"] as const },
  teachers: {
    all: ["teachers"] as const,
    list: (filters: unknown) => ["teachers", "list", filters] as const,
  },
} as const;

"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { store } from "@/store";

// Create a client
// You might want to configure default options here (e.g., staleTime, gcTime)
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      gcTime: 1000 * 60 * 5,
      staleTime: 1000 * 60 * 5,
      placeholderData: (prev: unknown) => prev,
    },
  },
});

/**
 * The cache lives as long as the tab, so without this the next person to sign in (without a page
 * refresh) would be served the previous account's cached data: their name and avatar from
 * GET /auth/me, KYC, wallet, orders… Drop everything whenever the signed-in account changes,
 * including logout. The store notifies synchronously on dispatch, before React re-renders.
 */
const accountOf = () => {
  const user = store.getState().auth.user;
  return user?.id ?? user?.email ?? null;
};
let signedInAs = accountOf();
store.subscribe(() => {
  const account = accountOf();
  if (account === signedInAs) return;
  signedInAs = account;
  queryClient.clear();
});

export function QueryProvider({ children }: { children: React.ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

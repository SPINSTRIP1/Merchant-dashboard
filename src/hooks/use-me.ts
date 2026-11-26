import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { USER_ACCOUNT_URL } from "@/constants";
import api from "@/lib/api/axios-client";
import { useReduxAuth } from "@/hooks/use-redux-auth";
import type { AccountCapabilities, UserData } from "@/store/slices/authSlice";

interface MeResponse {
  user: UserData;
  permissions: AccountCapabilities;
}

/**
 * Fetches the signed-in account from `GET /auth/me` (user-account service) and syncs it into the
 * auth store, so profile changes and capability flags (`isMerchant`, `canCreateDeal`, …) made since
 * login show up without logging in again. Mount once, in the dashboard layout.
 */
export function useMe() {
  const { isAuthenticated, user, updateUser } = useReduxAuth();
  const account = user?.id ?? user?.email ?? null;

  const { data, isLoading, error, refetch } = useQuery<MeResponse | null>({
    // Keyed by account so one person's profile is never served to the next one to sign in.
    queryKey: ["auth-me", account],
    queryFn: async () => {
      try {
        const response = await api.get(`${USER_ACCOUNT_URL}/auth/me`);
        return (response.data.data as MeResponse) ?? null;
      } catch (error) {
        console.log("Error fetching current user:", error);
        return null;
      }
    },
    enabled: isAuthenticated,
    staleTime: 5 * 60 * 1000,
    // The app default keeps the previous key's data on screen, which here is the previous account.
    placeholderData: undefined,
  });

  useEffect(() => {
    if (!data?.user) return;
    // Belt and braces: never write another account's profile over the signed-in one.
    if (user?.id && data.user.id && data.user.id !== user.id) return;
    updateUser({ ...data.user, capabilities: data.permissions });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-run on new data only, not on our own update
  }, [data, updateUser]);

  return {
    user: data?.user ?? null,
    capabilities: data?.permissions ?? null,
    isLoading,
    error,
    refetch,
  };
}

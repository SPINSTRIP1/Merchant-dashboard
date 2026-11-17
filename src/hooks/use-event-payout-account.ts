/**
 * Where an event's ticket money is paid out. `payoutAccounts` is optional on
 * `POST/PATCH /events`; the first account is used, and without one the merchant's KYC bank
 * account gets the payout. `useResolveEventPayoutAccount` checks the account name first via
 * `POST /events/payout-accounts/resolve`.
 */
import { useQuery } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { SERVER_URL } from "@/constants";
import api from "@/lib/api/axios-client";
import { handleAxiosError } from "@/lib/api/handle-axios-error";
import { accountNameFrom } from "@/hooks/use-kyc";

export interface EventPayoutAccount {
  bankCode: string;
  accountNumber: string;
  /** Filled once the account resolves (or when the API returns it with the event). */
  accountName?: string;
  bankName?: string;
}

/** The account holder's name for a bank + 10-digit account number, once both are filled in. */
export function useResolveEventPayoutAccount({ bankCode, accountNumber }: { bankCode?: string; accountNumber?: string }) {
  const enabled = !!bankCode && /^\d{10}$/.test(accountNumber ?? "");
  const { data, isLoading, error } = useQuery<string>({
    queryKey: ["event-payout-resolve-account", bankCode, accountNumber],
    enabled,
    retry: false,
    queryFn: async () => {
      const response = await api.post(`${SERVER_URL}/events/payout-accounts/resolve`, { bankCode, accountNumber });
      return accountNameFrom(response.data.data);
    },
  });

  return {
    accountName: data ?? "",
    isResolving: enabled && isLoading,
    error: enabled && error ? handleAxiosError(error as AxiosError) : null,
  };
}

/** API shape for `payoutAccounts`: bank code and number only. */
export const toPayoutAccounts = (accounts: EventPayoutAccount[] | undefined) =>
  (accounts ?? [])
    .filter((a) => a.bankCode && /^\d{10}$/.test(a.accountNumber))
    .map(({ bankCode, accountNumber }) => ({ bankCode, accountNumber }));

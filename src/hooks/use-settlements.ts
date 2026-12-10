/**
 * Settlements from the Menu and Events services. Every figure — totals, period buckets, daily
 * cards — comes from the API.
 *   Menu: an order is settled once its payment is confirmed (CONFIRMED, PROCESSING or COMPLETED).
 *   Events: a paid ticket registration (COMPLETED); `payoutStatus` says whether the LedgerBlock bank
 *   payout to the merchant went through.
 *   GET /{menu|events}/settlements             settled rows, paged, with a summary and daily breakdown
 *   GET /{menu|events}/settlements/analytics   last 7 / 30 days, this / last month (+ custom), daily cards
 */
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { SERVER_URL } from "@/constants";
import api from "@/lib/api/axios-client";

export type SettlementSource = "menu" | "events";

/** Events only: the LedgerBlock bank payout to the merchant for a paid registration. */
export type SettlementPayoutStatus = "NOT_APPLICABLE" | "SETTLED" | "FAILED";

/** How each bank payout status reads to merchants. */
export const PAYOUT_LABELS: Record<string, string> = {
  SETTLED: "Paid out",
  FAILED: "Payout failed",
  NOT_APPLICABLE: "No bank payout",
};

export interface Settlement {
  /** Order receipt code ("SS-FF29D3") or registration reference. */
  reference: string;
  /** Product line, e.g. "Menu" or "Events". */
  type: string;
  /** Menu: first item, e.g. "Jollof Rice +2 more". Events: event (and ticket) name. */
  item: string;
  customer: string;
  amount: number;
  currency: string;
  settledOn: string;
  /** e.g. "Settled". */
  status: string;
  /** Order id (Menu) or registration id (Events). */
  orderId: string;
  /** Events only; null for Menu. */
  payoutStatus: string | null;
  /** Events only, when the API includes it; null otherwise. */
  eventId: string | null;
  /** The buyer's email when the API sends it (used to count unique customers). */
  customerEmail: string | null;
}

export interface SettlementDay {
  /** "YYYY-MM-DD". */
  date: string;
  count: number;
  totalAmount: number;
}

export interface SettlementTotals {
  count: number;
  totalAmount: number;
  from: string | null;
  to: string | null;
}

export type SettlementPeriod = "last7Days" | "last30Days" | "thisMonth" | "lastMonth" | "custom";

interface RangeOptions {
  from?: Date | null;
  to?: Date | null;
}

const rangeParams = ({ from, to }: RangeOptions) => ({
  ...(from && { from: from.toISOString() }),
  ...(to && { to: to.toISOString() }),
});

const num = (value: unknown) => Number(value) || 0;
const text = (...values: unknown[]) => {
  const found = values.find((v) => typeof v === "string" && v.trim());
  return found ? String(found) : "";
};

/** One settlement row from either service, whatever field names it uses. */
export const toSettlement = (row: Record<string, unknown>, source: SettlementSource): Settlement => ({
  reference: text(row.reference, row.registrationCode, row.registrationId, row.id),
  type: text(row.type) || (source === "events" ? "Events" : "Menu"),
  item: text(row.item, row.eventName, row.ticketTierName),
  customer: text(row.customer, row.guestName, row.name) || "Guest",
  amount: num(row.amount ?? row.totalAmount),
  currency: text(row.currency) || "NGN",
  settledOn: text(row.settledOn, row.completedAt),
  status: text(row.status) || "Settled",
  orderId: text(row.orderId, row.registrationId, row.id, row.reference),
  payoutStatus: source === "events" ? text(row.merchantPayoutStatus, row.payoutStatus) || null : null,
  eventId: source === "events" ? text(row.eventId, (row.event as Record<string, unknown> | undefined)?.id) || null : null,
  customerEmail: text(row.customerEmail, row.email, row.guestEmail).toLowerCase() || null,
});

const toDay = (raw: Record<string, unknown>): SettlementDay => ({
  date: String(raw.date),
  count: num(raw.count),
  totalAmount: num(raw.totalAmount),
});

/**
 * One page of settled orders, newest first. `summary` and `days` cover the whole filtered window,
 * not just this page. `search` matches reference, customer or item.
 */
export function useSettlements({
  source = "menu",
  page = 1,
  limit = 20,
  from,
  to,
  search,
  payoutStatus,
}: RangeOptions & {
  source?: SettlementSource;
  page?: number;
  limit?: number;
  search?: string;
  /** Events only: filter by the merchant bank payout status. */
  payoutStatus?: SettlementPayoutStatus | null;
} = {}) {
  const { data, isLoading } = useQuery({
    queryKey: ["settlements", source, page, limit, from?.toISOString(), to?.toISOString(), search ?? "", payoutStatus ?? ""],
    queryFn: async () => {
      try {
        const response = await api.get(`${SERVER_URL}/${source}/settlements`, {
          params: {
            page,
            limit,
            ...rangeParams({ from, to }),
            ...(search?.trim() && { search: search.trim() }),
            ...(source === "events" && payoutStatus && { merchantPayoutStatus: payoutStatus }),
          },
        });
        const d = response.data?.data ?? {};
        return {
          settlements: ((d.data ?? []) as Record<string, unknown>[]).map((row) => toSettlement(row, source)),
          summary: { count: num(d.summary?.count), totalAmount: num(d.summary?.totalAmount) },
          days: ((d.dailyBreakdown ?? []) as Record<string, unknown>[]).map(toDay),
          total: num(d.count),
          lastPage: num(d.lastpage) || 1,
        };
      } catch (error) {
        console.log("Error fetching settlements:", error);
        return null;
      }
    },
    placeholderData: keepPreviousData,
  });

  return {
    settlements: data?.settlements ?? [],
    summary: data?.summary ?? { count: 0, totalAmount: 0 },
    days: data?.days ?? [],
    total: data?.total ?? 0,
    lastPage: data?.lastPage ?? 1,
    isLoading,
  };
}

/** Settlement totals by period, plus daily cards for the last `dailyDays` days (max 31). */
export function useSettlementAnalytics({
  source = "menu",
  dailyDays = 7,
  from,
  to,
}: RangeOptions & { source?: SettlementSource; dailyDays?: number } = {}) {
  const { data, isLoading } = useQuery({
    queryKey: ["settlement-analytics", source, dailyDays, from?.toISOString(), to?.toISOString()],
    queryFn: async () => {
      try {
        const response = await api.get(`${SERVER_URL}/${source}/settlements/analytics`, {
          params: { dailyDays, ...rangeParams({ from, to }) },
        });
        const d = response.data?.data ?? {};
        const periods = (d.periods ?? {}) as Record<string, Record<string, unknown>>;
        return {
          periods: Object.fromEntries(
            Object.entries(periods).map(([key, p]) => [
              key,
              {
                count: num(p.count),
                totalAmount: num(p.totalAmount),
                from: (p.from as string) ?? null,
                to: (p.to as string) ?? null,
              },
            ]),
          ) as Partial<Record<SettlementPeriod, SettlementTotals>>,
          days: ((d.dailyBreakdown ?? []) as Record<string, unknown>[]).map(toDay),
        };
      } catch (error) {
        console.log("Error fetching settlement analytics:", error);
        return null;
      }
    },
  });

  return { periods: data?.periods ?? {}, days: data?.days ?? [], isLoading };
}

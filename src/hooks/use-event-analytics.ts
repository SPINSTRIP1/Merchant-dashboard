/**
 * Overview analytics, from Event Planner for now (other apps join later). Every figure is from the API:
 *   Page visitors   sum of `totalImpressions` over the merchant's events (GET /events). All-time:
 *                   the API has no visitor counts by date.
 *   Transactions    paid registrations in the range (GET /events/settlements). One checkout can
 *                   buy several tickets, so this counts checkouts, not tickets.
 *   Sales           what customers paid for those registrations.
 *   Customers       unique buyers among them (by email when the API sends it, else by name).
 *   Settled to bank the part paid out to the merchant's bank (merchantPayoutStatus=SETTLED).
 *   Wallet balance  GET /wallet.
 */
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { SERVER_URL } from "@/constants";
import api from "@/lib/api/axios-client";
import { toSettlement, type Settlement } from "@/hooks/use-settlements";
import { useWallet, walletBalanceOf } from "@/hooks/use-wallet";

const PAGE = 100;
/** Most paid registrations read per range (20 pages); figures say when a range has more. */
const MAX_ROWS = 2000;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface AnalyticsPoint {
  key: string;
  label: string;
  sales: number;
  transactions: number;
  newCustomers: number;
}

export interface EventBreakdown {
  name: string;
  sales: number;
  transactions: number;
}

const num = (value: unknown) => Number(value) || 0;

interface SettlementPage {
  rows: Settlement[];
  count: number;
  totalAmount: number;
  lastPage: number;
}

async function settlementPage(params: Record<string, unknown>): Promise<SettlementPage> {
  const response = await api.get(`${SERVER_URL}/events/settlements`, { params });
  const d = response.data?.data ?? {};
  return {
    rows: ((d.data ?? []) as Record<string, unknown>[]).map((row) => toSettlement(row, "events")),
    count: num(d.summary?.count ?? d.count),
    totalAmount: num(d.summary?.totalAmount),
    lastPage: num(d.lastpage) || 1,
  };
}

/** Local-time bucket key: "2026-10" (monthly) or "2026-10-14" (daily). */
const bucketKey = (value: string | Date, monthly: boolean) => {
  const d = new Date(value);
  const month = String(d.getMonth() + 1).padStart(2, "0");
  return monthly ? `${d.getFullYear()}-${month}` : `${d.getFullYear()}-${month}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Daily points for ranges up to 100 days, monthly beyond; every point present, zero-filled. */
function emptySeries(from: Date, to: Date): AnalyticsPoint[] {
  const monthly = (to.getTime() - from.getTime()) / DAY_MS > 100;
  const points: AnalyticsPoint[] = [];
  const cursor = new Date(from);
  cursor.setHours(0, 0, 0, 0);
  if (monthly) cursor.setDate(1);
  while (cursor <= to) {
    points.push({
      key: bucketKey(cursor, monthly),
      label: monthly
        ? cursor.toLocaleDateString("en-NG", { month: "short", year: "2-digit" })
        : cursor.toLocaleDateString("en-NG", { day: "numeric", month: "short" }),
      sales: 0,
      transactions: 0,
      newCustomers: 0,
    });
    if (monthly) cursor.setMonth(cursor.getMonth() + 1);
    else cursor.setDate(cursor.getDate() + 1);
  }
  return points;
}

const customerKey = (row: Settlement) => row.customerEmail || row.customer.trim().toLowerCase();

/** Every figure the Overview shows for a date range. */
export function useEventAnalytics({ from, to }: { from: Date; to: Date }) {
  const span = to.getTime() - from.getTime();
  const prevFrom = new Date(from.getTime() - span);

  const sales = useQuery({
    queryKey: ["overview-event-sales", from.toISOString(), to.toISOString()],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const range = { from: from.toISOString(), to: to.toISOString() };
      try {
        const first = await settlementPage({ ...range, page: 1, limit: PAGE });
        const pages = Math.min(first.lastPage, MAX_ROWS / PAGE);
        const rest = await Promise.all(
          Array.from({ length: pages - 1 }, (_, i) => settlementPage({ ...range, page: i + 2, limit: PAGE })),
        );
        const rows = [first, ...rest].flatMap((p) => p.rows);
        const [previous, settled] = await Promise.all([
          settlementPage({ from: prevFrom.toISOString(), to: from.toISOString(), page: 1, limit: 1 }).catch(() => null),
          settlementPage({ ...range, merchantPayoutStatus: "SETTLED", page: 1, limit: 1 }).catch(() => null),
        ]);
        return {
          rows,
          truncated: first.count > rows.length,
          transactions: first.count,
          sales: first.totalAmount,
          salesPrev: previous?.totalAmount ?? null,
          settledCount: settled?.count ?? null,
          settledAmount: settled?.totalAmount ?? null,
        };
      } catch (error) {
        console.log("Error fetching event sales for the overview:", error);
        return null;
      }
    },
  });

  const visitors = useQuery({
    queryKey: ["overview-event-visitors"],
    queryFn: async () => {
      try {
        let page = 1;
        let lastPage = 1;
        let total = 0;
        let events = 0;
        do {
          const response = await api.get(`${SERVER_URL}/events`, { params: { page, limit: PAGE } });
          const d = response.data?.data ?? {};
          const list = (d.data ?? d.events ?? []) as Record<string, unknown>[];
          list.forEach((event) => {
            total += num(event.totalImpressions ?? event.impressions);
          });
          events += list.length;
          lastPage = num(d.lastpage ?? d.pagination?.totalPages) || 1;
          page += 1;
        } while (page <= Math.min(lastPage, 10));
        return { total, events };
      } catch (error) {
        console.log("Error fetching event visitors for the overview:", error);
        return null;
      }
    },
  });

  const { wallets, isLoading: walletLoading } = useWallet();

  const data = sales.data;
  const rows = data?.rows ?? [];
  const monthly = span / DAY_MS > 100;
  const series = emptySeries(from, to);
  const byKey = new Map(series.map((point) => [point.key, point]));
  const firstPurchase = new Map<string, string>();
  const byEvent = new Map<string, EventBreakdown>();
  for (const row of rows) {
    const point = byKey.get(bucketKey(row.settledOn, monthly));
    if (point) {
      point.sales += row.amount;
      point.transactions += 1;
    }
    const key = customerKey(row);
    const seen = firstPurchase.get(key);
    if (!seen || new Date(row.settledOn) < new Date(seen)) firstPurchase.set(key, row.settledOn);
    const eventKey = row.eventId ?? row.item;
    const entry = byEvent.get(eventKey) ?? { name: row.item || "Event", sales: 0, transactions: 0 };
    entry.sales += row.amount;
    entry.transactions += 1;
    byEvent.set(eventKey, entry);
  }
  firstPurchase.forEach((date) => {
    const point = byKey.get(bucketKey(date, monthly));
    if (point) point.newCustomers += 1;
  });

  return {
    /** Paid registrations (checkouts) in the range; null if the service couldn't be read. */
    transactions: data ? data.transactions : null,
    sales: data ? data.sales : null,
    salesPrev: data?.salesPrev ?? null,
    customers: data ? firstPurchase.size : null,
    settledToBank: data && data.settledAmount !== null ? { count: data.settledCount ?? 0, amount: data.settledAmount } : null,
    /** True when the range has more paid registrations than were read, so customers/charts are partial. */
    truncated: data?.truncated ?? false,
    visitors: visitors.data ?? null,
    walletBalance: walletBalanceOf(wallets),
    series,
    byEvent: [...byEvent.values()].sort((a, b) => b.sales - a.sales),
    recent: rows.slice(0, 7),
    isLoading: sales.isLoading,
    isVisitorsLoading: visitors.isLoading,
    isWalletLoading: walletLoading,
  };
}

"use client";

import { Suspense, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { CalendarDays, CalendarRange, Clock, Download, Landmark, Wallet } from "lucide-react";
import DateRangeControl from "@/components/date-range-control";
import Loader from "@/components/loader";
import EmptyState from "@/components/empty-state";
import PageHeader from "@/components/page-header";
import PaginationButton from "@/components/pagination-button";
import SearchBar from "@/components/search-bar";
import StatCard from "@/components/stat-card";
import StatusPill from "@/components/status-pill";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useDebounce } from "@/hooks/use-debounce";
import {
  useSettlementAnalytics,
  useSettlements,
  type SettlementPayoutStatus,
  type SettlementPeriod,
  type SettlementSource,
} from "@/hooks/use-settlements";
import { cn } from "@/lib/utils";
import { exportCsv, fmtDate, fmtDateTime, formatNaira, rangeFor, type DateRange } from "@/utils";

const PAGE_SIZE = 20;

const PERIOD_CARDS: { key: SettlementPeriod; label: string; icon: React.ReactNode }[] = [
  { key: "last7Days", label: "Last 7 days", icon: <Clock /> },
  { key: "last30Days", label: "Last 30 days", icon: <CalendarRange /> },
  { key: "thisMonth", label: "This month", icon: <CalendarDays /> },
  { key: "lastMonth", label: "Last month", icon: <Wallet /> },
];

const SOURCES: { value: SettlementSource; label: string; subtitle: string; empty: string }[] = [
  {
    value: "menu",
    label: "Restaurant",
    subtitle: "Restaurant orders settle as soon as the guest's payment is confirmed.",
    empty: "Restaurant orders appear here once the guest's payment is confirmed.",
  },
  {
    value: "events",
    label: "Events",
    subtitle: "Paid ticket registrations, and whether each payout reached your bank.",
    empty: "Paid ticket registrations appear here once the guest's payment completes.",
  },
];

const PAYOUT_FILTERS: { value: SettlementPayoutStatus | null; label: string }[] = [
  { value: null, label: "All payouts" },
  { value: "SETTLED", label: "Paid out" },
  { value: "FAILED", label: "Payout failed" },
  { value: "NOT_APPLICABLE", label: "No bank payout" },
];

const PAYOUT_LABELS: Record<string, string> = {
  SETTLED: "Paid out",
  FAILED: "Payout failed",
  NOT_APPLICABLE: "No bank payout",
};

function SettlementContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const source: SettlementSource = searchParams.get("source") === "events" ? "events" : "menu";
  const sourceInfo = SOURCES.find((s) => s.value === source)!;
  const [payoutStatus, setPayoutStatus] = useState<SettlementPayoutStatus | null>(null);
  // null = all time.
  const [range, setRange] = useState<DateRange | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebounce(search, 400);

  const { periods, days, isLoading: analyticsLoading } = useSettlementAnalytics({ source, dailyDays: 7 });
  const { settlements, summary, total, lastPage, isLoading } = useSettlements({
    source,
    payoutStatus,
    page,
    limit: PAGE_SIZE,
    from: range?.from,
    to: range?.to,
    search: debouncedSearch,
  });

  const isEvents = source === "events";
  const filtersActive = !!range || !!debouncedSearch.trim() || (isEvents && !!payoutStatus);

  const setSource = (next: SettlementSource) => {
    const params = new URLSearchParams(searchParams.toString());
    if (next === "menu") params.delete("source");
    else params.set("source", next);
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    setPage(1);
    setPayoutStatus(null);
  };

  const handleExport = () =>
    exportCsv(
      `${source}-settlements-page-${page}.csv`,
      [
        "Reference",
        "Type",
        isEvents ? "Event" : "Item",
        "Customer",
        "Amount (NGN)",
        "Settled On",
        "Status",
        ...(isEvents ? ["Bank payout"] : []),
      ],
      settlements.map((row) => [
        row.reference,
        row.type,
        row.item,
        row.customer,
        row.amount,
        fmtDateTime(row.settledOn),
        row.status,
        ...(isEvents ? [PAYOUT_LABELS[row.payoutStatus ?? ""] ?? row.payoutStatus ?? ""] : []),
      ]),
    );

  return (
    <>
      <PageHeader
        title="Settlement"
        subtitle={sourceInfo.subtitle}
        actions={
          <Button variant="outline" onClick={handleExport} disabled={!settlements.length}>
            <Download /> Export
          </Button>
        }
      />

      <div role="tablist" aria-label="Settlement source" className="mb-4 inline-flex gap-1 rounded-full bg-muted/70 p-1">
        {SOURCES.map((option) => (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={source === option.value}
            onClick={() => setSource(option.value)}
            className={cn(
              "min-h-[38px] rounded-full px-4 text-sm font-semibold transition-colors",
              source === option.value
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {option.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {PERIOD_CARDS.map(({ key, label, icon }, i) =>
          analyticsLoading ? (
            <Skeleton key={key} className="h-[104px] rounded-2xl" />
          ) : (
            <StatCard
              key={key}
              index={i}
              accent={i === 0}
              label={label}
              value={formatNaira(periods[key]?.totalAmount ?? 0)}
              sub={`${(periods[key]?.count ?? 0).toLocaleString()} settled`}
              icon={icon}
            />
          ),
        )}
      </div>

      {days.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 text-sm font-bold text-foreground">Daily settlements · last 7 days</h2>
          <div className="no-scrollbar -mx-1 flex gap-3 overflow-x-auto px-1 pb-1">
            {days.map((day, i) => (
              <motion.button
                key={day.date}
                type="button"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.04 }}
                onClick={() => {
                  // Show that day's settlements in the table.
                  const from = new Date(`${day.date}T00:00:00`);
                  const to = new Date(`${day.date}T23:59:59.999`);
                  setRange({ preset: "custom", from, to });
                  setPage(1);
                }}
                className="min-w-[170px] rounded-2xl border bg-card p-4 text-left transition-colors hover:border-primary/40"
              >
                <p className="text-xs font-medium text-muted-foreground">{fmtDate(`${day.date}T00:00:00`)}</p>
                <p className="mt-1 font-display text-xl font-bold text-primary">{formatNaira(day.totalAmount)}</p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {day.count} {isEvents ? "registration" : "order"}
                  {day.count === 1 ? "" : "s"}
                </p>
              </motion.button>
            ))}
          </div>
        </section>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setRange(null);
            setPage(1);
          }}
          className={cn(
            "min-h-[44px] rounded-full border px-4 text-xs font-semibold transition-colors",
            !range ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground",
          )}
        >
          All time
        </button>
        <DateRangeControl
          value={range ?? rangeFor("month")}
          onChange={(next) => {
            setRange(next);
            setPage(1);
          }}
          className={cn(!range && "opacity-70")}
        />
        {isEvents && (
          <div className="no-scrollbar flex max-w-full gap-1 overflow-x-auto">
            {PAYOUT_FILTERS.map((filter) => (
              <button
                key={filter.label}
                type="button"
                onClick={() => {
                  setPayoutStatus(filter.value);
                  setPage(1);
                }}
                className={cn(
                  "min-h-[44px] shrink-0 rounded-full border px-4 text-xs font-semibold transition-colors",
                  payoutStatus === filter.value
                    ? "border-primary bg-primary text-primary-foreground"
                    : "bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                {filter.label}
              </button>
            ))}
          </div>
        )}
        <SearchBar
          placeholder={isEvents ? "Search guest, email, event…" : "Search reference, customer, item…"}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <p className="ml-auto text-xs text-muted-foreground">
          {summary.count.toLocaleString()} settled ·{" "}
          <span className="font-semibold text-foreground">{formatNaira(summary.totalAmount)}</span>
        </p>
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border bg-card">
        {isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : settlements.length ? (
          <>
            <div className="overflow-x-auto">
              <Table className={isEvents ? "min-w-[900px]" : "min-w-[760px]"}>
                <TableHeader>
                  <TableRow>
                    <TableHead>Reference</TableHead>
                    <TableHead>{isEvents ? "Event" : "Item"}</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Settled on</TableHead>
                    <TableHead>Status</TableHead>
                    {isEvents && <TableHead>Bank payout</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {settlements.map((row) => (
                    <TableRow key={row.orderId}>
                      <TableCell className="font-mono text-[11px] text-muted-foreground">{row.reference}</TableCell>
                      <TableCell className="max-w-[260px] truncate font-medium text-foreground">{row.item}</TableCell>
                      <TableCell className="text-muted-foreground">{row.customer}</TableCell>
                      <TableCell className="font-semibold text-foreground">{formatNaira(row.amount)}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{fmtDateTime(row.settledOn)}</TableCell>
                      <TableCell>
                        <StatusPill status={row.status} />
                      </TableCell>
                      {isEvents && (
                        <TableCell>
                          {row.payoutStatus ? (
                            <StatusPill
                              status={row.payoutStatus === "NOT_APPLICABLE" ? "draft" : row.payoutStatus}
                              label={PAYOUT_LABELS[row.payoutStatus] ?? row.payoutStatus}
                            />
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {lastPage > 1 && (
              <div className="border-t">
                <PaginationButton currentPage={page} totalPages={lastPage} onPageChange={setPage} />
              </div>
            )}
          </>
        ) : (
          <EmptyState
            icon={<Landmark />}
            title={filtersActive ? "No settlements match" : "No settlements yet"}
            description={
              filtersActive
                ? "Try another date range, search or payout filter."
                : sourceInfo.empty
            }
          />
        )}
      </div>
      {total > 0 && (
        <p className="mt-2 text-right text-[11px] text-muted-foreground">
          Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} of {total.toLocaleString()}
        </p>
      )}
    </>
  );
}

export default function SettlementPage() {
  return (
    <Suspense fallback={<Loader />}>
      <SettlementContent />
    </Suspense>
  );
}

"use client";

import { useState } from "react";
import { Landmark } from "lucide-react";
import EmptyState from "@/components/empty-state";
import PaginationButton from "@/components/pagination-button";
import StatusPill from "@/components/status-pill";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PAYOUT_LABELS, useSettlements, type SettlementPayoutStatus } from "@/hooks/use-settlements";
import { cn } from "@/lib/utils";
import { fmtDateTime, formatNaira } from "@/utils";

const PAYOUT_FILTERS: { value: SettlementPayoutStatus | null; label: string }[] = [
  { value: null, label: "All payouts" },
  { value: "SETTLED", label: "Paid out" },
  { value: "FAILED", label: "Payout failed" },
  { value: "NOT_APPLICABLE", label: "No bank payout" },
];

/**
 * Paid tickets for one event and whether each one's bank payout to the merchant went through.
 * `GET /events/settlements` has no event filter, so it's searched by the event's name and, when the
 * rows carry an `eventId`, narrowed to this event.
 */
export default function EventSettlements({ eventId, eventName }: { eventId: string; eventName: string }) {
  const [page, setPage] = useState(1);
  const [payoutStatus, setPayoutStatus] = useState<SettlementPayoutStatus | null>(null);
  const { settlements, summary, lastPage, isLoading } = useSettlements({
    source: "events",
    search: eventName,
    page,
    limit: 15,
    payoutStatus,
  });
  const rows = settlements.filter((row) => !row.eventId || row.eventId === eventId);

  return (
    <section>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h2 className="mr-2 font-display text-base font-bold text-foreground">Settlements</h2>
        <div className="flex flex-wrap gap-1.5">
          {PAYOUT_FILTERS.map((filter) => (
            <button
              key={filter.label}
              type="button"
              onClick={() => {
                setPayoutStatus(filter.value);
                setPage(1);
              }}
              className={cn(
                "rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                payoutStatus === filter.value
                  ? "border-primary bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted",
              )}
            >
              {filter.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3">
        <div className="rounded-2xl border bg-card p-4">
          <p className="text-xs text-muted-foreground">Settled tickets</p>
          <div className="mt-1 font-display text-xl font-bold text-foreground">
            {isLoading ? <Skeleton className="h-7 w-16" /> : summary.count.toLocaleString()}
          </div>
        </div>
        <div className="rounded-2xl border bg-card p-4">
          <p className="text-xs text-muted-foreground">Total settled</p>
          <div className="mt-1 font-display text-xl font-bold text-primary">
            {isLoading ? <Skeleton className="h-7 w-24" /> : formatNaira(summary.totalAmount)}
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border bg-card">
        {isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<Landmark />}
            title={payoutStatus ? "No settlements match" : "No settlements yet"}
            description={
              payoutStatus
                ? "Try another payout filter."
                : "Paid tickets for this event show here once the payment is confirmed."
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <Table className="min-w-[760px]">
              <TableHeader>
                <TableRow>
                  <TableHead>Reference</TableHead>
                  <TableHead>Ticket</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Settled on</TableHead>
                  <TableHead>Bank payout</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.orderId}>
                    <TableCell className="font-mono text-[11px] text-muted-foreground">{row.reference}</TableCell>
                    <TableCell className="max-w-[240px] truncate font-medium text-foreground">{row.item}</TableCell>
                    <TableCell className="text-muted-foreground">{row.customer}</TableCell>
                    <TableCell className="font-semibold text-foreground">{formatNaira(row.amount)}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{fmtDateTime(row.settledOn)}</TableCell>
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
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        {lastPage > 1 && (
          <div className="border-t">
            <PaginationButton currentPage={page} totalPages={lastPage} onPageChange={setPage} />
          </div>
        )}
      </div>
    </section>
  );
}

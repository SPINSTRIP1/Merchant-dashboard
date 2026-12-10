"use client";

import { useState } from "react";
import Link from "next/link";
import { Doughnut, Line } from "react-chartjs-2";
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  CalendarDays,
  Eye,
  Landmark,
  MapPin,
  Package,
  Tag,
  Ticket,
  TrendingDown,
  TrendingUp,
  Users,
  UtensilsCrossed,
  Wallet,
} from "lucide-react";
import PageHeader from "@/components/page-header";
import StatCard from "@/components/stat-card";
import ChartCard from "@/components/chart-card";
import StatusPill from "@/components/status-pill";
import EmptyState from "@/components/empty-state";
import DateRangeControl from "@/components/date-range-control";
import { Skeleton } from "@/components/ui/skeleton";
import { useOverview } from "@/hooks/use-overview";
import { useEventAnalytics } from "@/hooks/use-event-analytics";
import { PAYOUT_LABELS } from "@/hooks/use-settlements";
import {
  areaDataset,
  doughnutChartOptions,
  doughnutData,
  lineChartOptions,
  useChartThemeKey,
} from "@/lib/chart-theme";
import { formatNaira, rangeFor, timeAgo, type DateRange } from "@/utils";

/** Shown in a card when its figure couldn't be read, instead of a misleading zero. */
const UNAVAILABLE = "—";

export default function OverviewPage() {
  const chartKey = useChartThemeKey();
  const [range, setRange] = useState<DateRange>(() => rangeFor("month"));
  const { counts, recentEvents, isRecentEventsLoading } = useOverview();
  const analytics = useEventAnalytics(range);

  const salesDelta =
    analytics.sales !== null && analytics.salesPrev ? ((analytics.sales - analytics.salesPrev) / analytics.salesPrev) * 100 : null;
  const salesByEvent = analytics.byEvent.filter((e) => e.sales > 0).map((e) => ({ name: e.name, value: e.sales }));
  const transactionsByEvent = analytics.byEvent.map((e) => ({ name: e.name, value: e.transactions }));
  const loadingValue = <Skeleton className="h-7 w-20" />;

  return (
    <>
      <PageHeader
        title="Overview"
        subtitle="Everything happening across your business, in one glance."
        actions={<DateRangeControl value={range} onChange={setRange} />}
      />

      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-base font-bold text-foreground">Sales and customers</h2>
        <p className="text-xs text-muted-foreground">From Event Planner for now. Other apps will be added here.</p>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard
          index={0}
          label="Page Visitors"
          value={analytics.isVisitorsLoading ? loadingValue : analytics.visitors ? analytics.visitors.total.toLocaleString() : UNAVAILABLE}
          sub={analytics.visitors ? `all time, across ${analytics.visitors.events} event page${analytics.visitors.events === 1 ? "" : "s"}` : "event page views"}
          icon={<Eye />}
        />
        <StatCard
          index={1}
          label="Customers"
          value={analytics.isLoading ? loadingValue : analytics.customers !== null ? analytics.customers.toLocaleString() : UNAVAILABLE}
          sub="unique buyers in range"
          icon={<Users />}
        />
        <StatCard
          index={2}
          label="Transactions"
          value={analytics.isLoading ? loadingValue : analytics.transactions !== null ? analytics.transactions.toLocaleString() : UNAVAILABLE}
          sub="paid checkouts (one can buy several tickets)"
          icon={<ArrowLeftRight />}
        />
        <StatCard
          index={3}
          accent
          label="Sales"
          value={analytics.isLoading ? loadingValue : analytics.sales !== null ? formatNaira(analytics.sales) : UNAVAILABLE}
          sub={salesDelta === null ? "ticket sales in range" : `${salesDelta >= 0 ? "+" : ""}${salesDelta.toFixed(1)}% vs previous period`}
          icon={salesDelta !== null && salesDelta < 0 ? <TrendingDown /> : <TrendingUp />}
        />
        <StatCard
          index={4}
          label="Settled to Bank"
          value={analytics.isLoading ? loadingValue : analytics.settledToBank ? formatNaira(analytics.settledToBank.amount) : UNAVAILABLE}
          sub={analytics.settledToBank ? `${analytics.settledToBank.count.toLocaleString()} payouts in range` : "payouts to your bank"}
          icon={<Landmark />}
        />
        <StatCard
          index={5}
          label="Wallet Balance"
          value={analytics.isWalletLoading ? loadingValue : analytics.walletBalance !== null ? formatNaira(analytics.walletBalance) : UNAVAILABLE}
          sub={analytics.walletBalance !== null ? "available now" : "no wallet yet"}
          icon={<Wallet />}
        />
      </div>
      {analytics.truncated && (
        <p className="mt-2 text-[11px] text-muted-foreground">
          This range has a lot of sales, so customers and the charts are based on the latest 2,000. Totals cover them all.
        </p>
      )}

      <h2 className="mb-3 mt-8 font-display text-base font-bold text-foreground">Your business</h2>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
        <StatCard index={0} label="Events" value={counts.activeEvents.toLocaleString()} sub={`${counts.upcomingEvents.toLocaleString()} upcoming`} icon={<CalendarDays />} />
        <StatCard index={1} label="Total Menu" value={counts.menuItems.toLocaleString()} sub="available dishes" icon={<UtensilsCrossed />} />
        <StatCard index={2} label="Total Inventory" value={counts.inventoryItems.toLocaleString()} sub={`${counts.inventoryInStock.toLocaleString()} in stock`} icon={<Package />} />
        <StatCard index={3} label="Low Stock" value={counts.lowStock.toLocaleString()} sub="items at or below threshold" icon={<AlertTriangle />} />
        <StatCard index={4} label="Places" value={counts.places.toLocaleString()} sub="listed locations" icon={<MapPin />} />
        <StatCard index={5} label="Deals" value={counts.activeDeals.toLocaleString()} sub="active deals" icon={<Tag />} />
        <Link
          href="/discover"
          className="card-hover flex min-h-[112px] items-center justify-center gap-2 rounded-2xl border border-dashed border-primary/40 bg-primary/5 p-4 text-center text-sm font-semibold text-primary xl:col-span-2"
        >
          View on SpinStrip Discover <ArrowRight className="h-4 w-4 shrink-0" />
        </Link>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <ChartCard title="Sales" subtitle="Ticket sales over time" delay={0.1}>
          <div className="h-[260px]">
            <Line
              key={chartKey}
              data={{
                labels: analytics.series.map((p) => p.label),
                datasets: [areaDataset("Sales", analytics.series.map((p) => p.sales), "chart-1")],
              }}
              options={lineChartOptions({
                formatY: (v) => formatNaira(v),
                tooltipLabel: (v) => `Sales: ${formatNaira(v)}`,
              })}
            />
          </div>
        </ChartCard>
        <ChartCard title="New Customers" subtitle="First-time buyers over time" delay={0.15}>
          <div className="h-[260px]">
            <Line
              key={chartKey}
              data={{
                labels: analytics.series.map((p) => p.label),
                datasets: [areaDataset("New customers", analytics.series.map((p) => p.newCustomers), "chart-2")],
              }}
              options={lineChartOptions({
                integerTicks: true,
                tooltipLabel: (v) => `${v} new customer${v === 1 ? "" : "s"}`,
              })}
            />
          </div>
        </ChartCard>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <ChartCard title="Sales by Event" subtitle="Share of ticket sales in range" delay={0.2}>
          {salesByEvent.length ? (
            <div className="h-[280px]">
              <Doughnut key={chartKey} data={doughnutData(salesByEvent)} options={doughnutChartOptions({ formatValue: (v) => formatNaira(v) })} />
            </div>
          ) : (
            <EmptyState icon={<Ticket />} title="No sales in range" hint="Try a wider date range." />
          )}
        </ChartCard>
        <ChartCard title="Transactions by Event" subtitle="Paid checkouts per event in range" delay={0.25}>
          {transactionsByEvent.length ? (
            <div className="h-[280px]">
              <Doughnut
                key={chartKey}
                data={doughnutData(transactionsByEvent, 2)}
                options={doughnutChartOptions({ formatValue: (v) => `${v} transaction${v === 1 ? "" : "s"}` })}
              />
            </div>
          ) : (
            <EmptyState icon={<ArrowLeftRight />} title="No transactions in range" hint="Try a wider date range." />
          )}
        </ChartCard>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <ChartCard
          title="Recent Transactions"
          subtitle="Latest paid tickets in range"
          action={
            <Link href="/settlement?source=events" className="hover:underline">
              View all
            </Link>
          }
          delay={0.3}
        >
          {analytics.isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-12" />
              ))}
            </div>
          ) : analytics.recent.length ? (
            <ul className="divide-y">
              {analytics.recent.map((tx) => (
                <li key={tx.orderId} className="flex items-center gap-3 py-2.5">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                    <Ticket className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">{tx.item}</p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {tx.customer} · {timeAgo(tx.settledOn)}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className="text-sm font-semibold text-foreground">{formatNaira(tx.amount)}</span>
                    {tx.payoutStatus && (
                      <StatusPill
                        status={tx.payoutStatus === "NOT_APPLICABLE" ? "draft" : tx.payoutStatus}
                        label={PAYOUT_LABELS[tx.payoutStatus] ?? tx.payoutStatus}
                      />
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={<ArrowLeftRight />} title="No transactions in range" hint="Paid tickets show here." />
          )}
        </ChartCard>

        <ChartCard
          title="Recent Events"
          subtitle="Your latest events"
          action={
            <Link href="/apps-tools/event-planner" className="hover:underline">
              Manage
            </Link>
          }
          delay={0.35}
        >
          {isRecentEventsLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-12" />
              ))}
            </div>
          ) : recentEvents.length ? (
            <ul className="divide-y">
              {recentEvents.map((event) => {
                const start = new Date(event.startDate);
                return (
                  <li key={event.id ?? event.name} className="flex items-center gap-3 py-2.5">
                    <span className="brand-gradient-soft grid h-10 w-10 shrink-0 place-items-center rounded-xl text-primary">
                      <span className="flex flex-col items-center">
                        <span className="text-sm font-bold leading-none">{start.getDate()}</span>
                        <span className="text-[9px] font-semibold uppercase">
                          {start.toLocaleDateString("en-NG", { month: "short" })}
                        </span>
                      </span>
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">{event.name}</p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {[event.city, event.state].filter(Boolean).join(", ")} ·{" "}
                        {event.expectedGuests?.toLocaleString() ?? 0} expected
                      </p>
                    </div>
                    <StatusPill
                      status={event.status ?? "draft"}
                      label={event.status === "INACTIVE" ? "Cancelled" : undefined}
                    />
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState
              icon={<CalendarDays />}
              title="No events yet"
              hint="Events you create will appear here."
              action={
                <Link href="/apps-tools/event-planner" className="text-sm font-semibold text-primary hover:underline">
                  Create an event
                </Link>
              }
            />
          )}
        </ChartCard>
      </div>
    </>
  );
}

import { useInventoryStats } from "@/hooks/use-inventory";
import { useDealStats } from "@/hooks/use-deals";
import { useEventStats, useRecentEvents } from "@/hooks/use-events";
import { useMenuItemsCount } from "@/hooks/use-menu";
import { usePlacesCount } from "@/hooks/use-places";

/**
 * Business counts for the Overview page, all from live endpoints: menu items, inventory stats,
 * places, deal stats, event stats and recent events. The money and customer analytics come from
 * `useEventAnalytics` (Event Planner for now).
 */
export function useOverview() {
  const menu = useMenuItemsCount({ status: "AVAILABLE" });
  const inventory = useInventoryStats();
  const places = usePlacesCount();
  const deals = useDealStats();
  const events = useEventStats();
  const recentEvents = useRecentEvents({ limit: 5 });

  return {
    counts: {
      menuItems: menu.count,
      inventoryItems: inventory.stats?.totalItems ?? 0,
      inventoryInStock: inventory.stats?.inStock ?? 0,
      lowStock: inventory.stats?.lowStock ?? 0,
      places: places.count,
      activeDeals: deals.stats?.active ?? 0,
      activeEvents: events.stats?.active ?? 0,
      upcomingEvents: events.stats?.upcoming ?? 0,
    },
    isCountsLoading:
      menu.isLoading || inventory.isLoading || places.isLoading || deals.isLoading || events.isLoading,
    recentEvents: recentEvents.events,
    isRecentEventsLoading: recentEvents.isLoading,
  };
}

import { PageHeader } from "@/components/app/page-parts";
import { NotificationList } from "@/components/account/notification-list";
import { requireUser } from "@/lib/auth/session";
import { listMyNotifications } from "@/lib/data/account";
import { Button } from "@/components/ui/button";
import { markNotificationsReadAction } from "@/lib/social/actions";

export const metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const user = await requireUser("/account/notifications");
  const items = await listMyNotifications(user);
  return (
    <>
      <PageHeader title="Notifications" description="Updates about your orders, payments and refunds." />
      {items.some((n) => !n.readAt) && (
        <form action={markNotificationsReadAction} className="mb-4">
          <Button type="submit" variant="outline" className="h-9">
            Mark all as read
          </Button>
        </form>
      )}
      <NotificationList items={items} />
    </>
  );
}

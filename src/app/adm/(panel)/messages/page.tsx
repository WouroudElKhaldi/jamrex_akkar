import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { db } from "@/lib/db";
import { adminBase, requireStaff } from "@/lib/auth";
import { adminT } from "@/lib/admin-t";
import { formatDate } from "@/lib/utils";
import { emailProvider } from "@/lib/notify";
import { deleteMessage, markMessageRead, refreshEmailStatuses } from "@/actions/admin/content";
import { Badge, Button, Card } from "@/components/ui";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { Empty, PageHeader, TableWrap, tableCls, tdCls, thCls } from "@/components/admin/bits";

export const metadata = { title: "Inbox & emails" };

// Resend's last_event values (plus our own sent/failed) -> badge colour
const STATUS_TONE: Record<string, "ok" | "danger" | "warn" | "muted" | "brand"> = {
  delivered: "ok", opened: "ok", clicked: "ok", sent: "brand", queued: "muted", scheduled: "muted",
  delivery_delayed: "warn", failed: "danger", bounced: "danger", complained: "danger", canceled: "muted",
};

export default async function MessagesPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requireStaff("messages.view");
  const { t, locale } = await adminT();
  const base = adminBase();
  const tab = (await searchParams).tab === "emails" ? "emails" : "inbox";

  const tabs = (
    <div className="mb-5 flex gap-2">
      {(["inbox", "emails"] as const).map((k) => (
        <Link key={k} href={`${base}/messages?tab=${k}`} className={`rounded-xl px-4 py-2 text-sm font-bold transition ${tab === k ? "bg-brand text-brand-fg shadow-card" : "border border-border hover:bg-surface-2"}`}>
          {t(k === "inbox" ? "a.msgTabInbox" : "a.msgTabEmails")}
        </Link>
      ))}
    </div>
  );

  // ───────── every e-mail the site sent ─────────
  if (tab === "emails") {
    const startOfDay = new Date(new Date().setHours(0, 0, 0, 0));
    const startOfMonth = new Date(startOfDay.getFullYear(), startOfDay.getMonth(), 1);
    const [rows, today, month] = await Promise.all([
      db.emailLog.findMany({ orderBy: { createdAt: "desc" }, take: 200 }),
      db.emailLog.count({ where: { ok: true, createdAt: { gte: startOfDay } } }),
      db.emailLog.count({ where: { ok: true, createdAt: { gte: startOfMonth } } }),
    ]);
    return (
      <>
        <PageHeader title={t("a.messages")} />
        {tabs}
        {!emailProvider() && <Card className="mb-4 p-4 text-sm text-warn">{t("a.emailNotSetUp")}</Card>}
        <div className="mb-4 flex flex-wrap items-center gap-3">
          {/* Resend's free plan: 100 a day, 3,000 a month */}
          <Badge tone={today >= 90 ? "danger" : "muted"}>{t("a.emailSentToday")}: {today} / 100</Badge>
          <Badge tone={month >= 2700 ? "danger" : "muted"}>{t("a.emailSentMonth")}: {month} / 3,000</Badge>
          <form action={refreshEmailStatuses} className="ms-auto">
            <Button size="sm" variant="outline" type="submit" title={t("a.emailRefreshHelp")}>
              <RefreshCw className="h-4 w-4" /> {t("a.emailRefresh")}
            </Button>
          </form>
        </div>
        {rows.length === 0 ? <Empty>{t("a.emailNone")}</Empty> : (
          <TableWrap>
            <table className={tableCls}>
              <thead>
                <tr>
                  <th className={thCls}>{t("a.when")}</th>
                  <th className={thCls}>{t("a.emailTo")}</th>
                  <th className={thCls}>{t("a.emailSubject")}</th>
                  <th className={thCls}>{t("a.emailType")}</th>
                  <th className={thCls}>{t("a.emailStatus")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className={`${tdCls} whitespace-nowrap text-xs text-muted`}>{formatDate(r.createdAt, locale)}</td>
                    <td className={tdCls} dir="ltr">{r.to}</td>
                    <td className={tdCls}>{r.subject}</td>
                    <td className={`${tdCls} text-xs`}>{t(`a.emailKind_${r.kind.replace(".", "_")}`)}</td>
                    <td className={tdCls}>
                      <Badge tone={STATUS_TONE[r.status] ?? "muted"}>{r.status.replace("_", " ")}</Badge>
                      {r.error && <p className="mt-1 max-w-xs text-xs text-danger">{r.error}</p>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </>
    );
  }

  // ───────── contact form inbox ─────────
  const msgs = await db.contactMessage.findMany({ orderBy: { createdAt: "desc" }, take: 200 });
  return (
    <>
      <PageHeader title={t("a.messages")} />
      {tabs}
      {msgs.length === 0 ? <Empty>{t("a.noData")}</Empty> : (
        <div className="space-y-3">
          {msgs.map((m) => (
            <Card key={m.id} className="p-5">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold">{m.name} {!m.read && <Badge tone="danger">{t("a.unread")}</Badge>}</p>
                <span className="text-xs text-muted">{formatDate(m.createdAt, locale)}</span>
              </div>
              <p className="whitespace-pre-line text-sm">{m.message}</p>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                <a href={`tel:${m.phone}`} dir="ltr" className="font-semibold text-brand">{m.phone}</a>
                {m.email && <a href={`mailto:${m.email}`} dir="ltr" className="text-muted">{m.email}</a>}
                <span className="ms-auto flex gap-2">
                  {!m.read && <form action={markMessageRead}><input type="hidden" name="id" value={m.id} /><Button size="sm" variant="outline" type="submit">{t("a.markRead")}</Button></form>}
                  <form action={deleteMessage}><input type="hidden" name="id" value={m.id} /><ConfirmButton message={t("a.confirmDelete")} /></form>
                </span>
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}

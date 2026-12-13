import type { Metadata } from "next";
import { desc, eq, inArray } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { assignments, groups, participants, users } from "@/db/schema";
import { PageShell } from "@/components/page-shell";
import { getCurrentUser } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { format, t } from "@/lib/i18n";

export const metadata: Metadata = { title: t.adminView.title, robots: { index: false } };

export default async function AdminViewPage() {
  const adminEmail = env.ADMIN_EMAIL;
  const user = await getCurrentUser();

  if (!adminEmail || !user || user.email !== adminEmail) {
    redirect("/");
  }

  const allGroups = await db
    .select({
      id: groups.id,
      name: groups.name,
      status: groups.status,
      adminName: users.name,
      adminEmail: users.email,
      createdAt: groups.createdAt,
    })
    .from(groups)
    .innerJoin(users, eq(users.id, groups.adminId))
    .orderBy(desc(groups.createdAt));

  const giver = alias(participants, "giver");
  const receiver = alias(participants, "receiver");

  const drawnGroupIds = allGroups.filter((g) => g.status === "drawn").map((g) => g.id);
  const allAssignments: Record<string, { id: string; giver: string; receiver: string }[]> = {};

  if (drawnGroupIds.length > 0) {
    const rows = await db
      .select({
        id: assignments.id,
        groupId: assignments.groupId,
        giver: giver.name,
        receiver: receiver.name,
      })
      .from(assignments)
      .innerJoin(giver, eq(giver.id, assignments.giverId))
      .innerJoin(receiver, eq(receiver.id, assignments.receiverId))
      .where(inArray(assignments.groupId, drawnGroupIds))
      .orderBy(giver.name);

    for (const row of rows) {
      (allAssignments[row.groupId] ??= []).push(row);
    }
  }

  return (
    <PageShell back="/" title={t.adminView.title}>
      <p className="text-muted font-semibold">{format(t.adminView.groupCount, { count: allGroups.length })}</p>

      {allGroups.length === 0 ? (
        <p className="card font-semibold text-muted">{t.adminView.noGroups}</p>
      ) : (
        <ul className="space-y-4">
          {allGroups.map((group) => (
            <li key={group.id}>
              <div className="card space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xl font-black">{group.name}</p>
                    <p className="text-sm text-muted">
                      {t.adminView.admin}: {group.adminName}
                      {group.adminEmail ? ` (${group.adminEmail})` : ""}
                    </p>
                  </div>
                  <span
                    className={`badge ${group.status === "drawn" ? "text-accent" : "text-muted"}`}
                    title={group.status === "drawn" ? t.adminView.drawn : t.adminView.draft}
                  >
                    {group.status === "drawn" ? t.adminView.drawn : t.adminView.draft}
                  </span>
                </div>

                {group.status !== "drawn" || !allAssignments[group.id] ? (
                  <p className="font-semibold text-muted">{t.adminView.noDraw}</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead className="border-b border-border text-sm font-extrabold text-muted">
                        <tr>
                          <th scope="col" className="px-3 py-2">
                            {t.adminView.giver}
                          </th>
                          <th scope="col" className="px-3 py-2">
                            {t.adminView.receiver}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {allAssignments[group.id]!.map((row) => (
                          <tr key={row.id}>
                            <td className="px-3 py-2 font-black">{row.giver}</td>
                            <td className="px-3 py-2 font-bold text-primary">🎁 {row.receiver}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </PageShell>
  );
}

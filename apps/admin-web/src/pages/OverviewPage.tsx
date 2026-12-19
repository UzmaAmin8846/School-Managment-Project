import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@school/shared";
import { Badge, EmptyState, ErrorState, LoadingState, PageHeader, Panel, StatCard } from "../components/ui";
import { describeAction, fetchOverviewCounts, fetchRecentActivity } from "../lib/api/overview";
import { timeAgo } from "../lib/format";
import { qk } from "../lib/queryClient";

export default function OverviewPage() {
  const { user } = useAuth();
  const counts = useQuery({ queryKey: qk.overview.counts(), queryFn: fetchOverviewCounts });
  const activity = useQuery({ queryKey: qk.overview.activity(), queryFn: () => fetchRecentActivity(8) });
  const c = counts.data;

  return (
    <>
      <PageHeader title="Overview" description={`Welcome back, ${user?.fullName ?? ""}. Live figures from the school database.`} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Students" icon="🎓" value={c?.students} loading={counts.isLoading} error={counts.isError} />
        <StatCard label="Teachers" icon="👩‍🏫" value={c?.teachers} loading={counts.isLoading} error={counts.isError} />
        <StatCard label="Inactive accounts" icon="⛔" value={c?.inactiveAccounts} loading={counts.isLoading} error={counts.isError} hint="Deactivated, cannot sign in" />
        <StatCard label="Awaiting first login" icon="🔑" value={c?.awaitingFirstLogin} loading={counts.isLoading} error={counts.isError} hint="Still on a temporary password" />
      </div>
      {counts.isError && <p role="alert" className="mt-2 text-sm text-red-600">Could not load counts. <button className="underline" onClick={() => void counts.refetch()}>Try again</button></p>}

      <Panel title="Recent activity" className="mt-6">
        {activity.isLoading && <LoadingState />}
        {activity.isError && <ErrorState error={activity.error} onRetry={() => void activity.refetch()} />}
        {activity.data && activity.data.length === 0 && <EmptyState title="No activity yet" description="Account changes and other audited actions will appear here." />}
        {activity.data && activity.data.length > 0 && (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {activity.data.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <span><Badge tone="info">{describeAction(a.action)}</Badge> <span className="ml-1 text-slate-500">{a.entityType}</span></span>
                <span className="text-slate-500">{a.actorName ?? "System"} · {timeAgo(a.createdAt)}</span>
              </li>))}
          </ul>)}
      </Panel>
      <p className="mt-4 text-xs text-slate-500">Charts and analytics arrive in Module 10, once there is academic and financial data to chart.</p>
    </>
  );
}

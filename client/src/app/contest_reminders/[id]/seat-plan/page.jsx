import SeatPlanViewer from "@/components/seat-plan/SeatPlanViewer";
import { Button } from "@/components/ui/button";
import { getActiveCustomContests } from "@/lib/action";
import { getContestSeatPlan } from "@/lib/seatPlanApi";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function ContestSeatPlanPage({ params }) {
  const { id } = await params;

  const [initialData, activeContests] = await Promise.all([
    getContestSeatPlan(id),
    getActiveCustomContests(),
  ]);

  const matchedContest = Array.isArray(activeContests)
    ? activeContests.find((c) => String(c.id) === String(id))
    : null;

  return (
    <main className="min-h-[100dvh] w-full bg-background px-4 py-6 sm:py-10">
      <div className="mx-auto max-w-5xl space-y-6">
        <div>
          <Button asChild variant="ghost" className="min-h-[44px] -ml-2 gap-2">
            <Link href="/contest_reminders?tab=mcc">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Contest Reminders
            </Link>
          </Button>
        </div>

        <SeatPlanViewer
          standalone
          contestId={id}
          contestName={matchedContest?.name || ""}
          initialData={initialData}
        />
      </div>
    </main>
  );
}

"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { getContestSeatPlan } from "@/lib/seatPlanApi";
import {
  AlertCircle,
  Check,
  Crosshair,
  ExternalLink,
  Eye,
  Link2,
  MapPin,
  Pencil,
  RefreshCw,
  Search,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import LabSeatGrid from "./LabSeatGrid";
import styles from "./SeatPlanViewer.module.css";
import {
  formatInlineSeatSummary,
  getConfiguredLabTemplates,
  pickInitialLabTab,
} from "./seatPlanViewerUtils.mjs";

const DEFAULT_VIEWER_API = {
  getContestSeatPlan,
};

export default function SeatPlanViewer({
  open = true,
  onOpenChange,
  contestId,
  contestName = "",
  standalone = false,
  initialData = null,
  apiAdapter = DEFAULT_VIEWER_API,
}) {
  const [loading, setLoading] = useState(!initialData);
  const [error, setError] = useState("");
  const [notFound, setNotFound] = useState(Boolean(initialData?.notFound));
  const [data, setData] = useState(initialData?.success ? initialData : null);
  const [activeTab, setActiveTab] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedLink, setCopiedLink] = useState(false);

  const mySeatElRef = useRef(null);

  const loadSeatPlan = useCallback(async () => {
    if (!contestId && contestId !== 0) return;
    setLoading(true);
    setError("");
    setNotFound(false);
    try {
      const res = await apiAdapter.getContestSeatPlan(contestId);
      if (!res?.success) {
        setData(null);
        setNotFound(Boolean(res?.notFound));
        setError(res?.error || "Could not load seat plan.");
      } else {
        setData(res);
      }
    } catch {
      setData(null);
      setError("Could not reach the seat plan service.");
    } finally {
      setLoading(false);
    }
  }, [contestId, apiAdapter]);

  useEffect(() => {
    if (!standalone && !open) return;
    if (initialData && String(initialData.seat_plan?.contest_id) === String(contestId)) {
      setData(initialData.success ? initialData : null);
      setNotFound(Boolean(initialData.notFound));
      setError(initialData.success ? "" : initialData.error || "");
      setLoading(false);
      return;
    }
    setSearchQuery("");
    loadSeatPlan();
  }, [standalone, open, contestId, initialData, loadSeatPlan]);

  const configuredTemplates = useMemo(
    () => getConfiguredLabTemplates(data?.seat_plan, data?.templates),
    [data],
  );

  useEffect(() => {
    if (configuredTemplates.length > 0) {
      setActiveTab(pickInitialLabTab(configuredTemplates, data?.my_seats));
    }
  }, [configuredTemplates, data?.my_seats]);

  const mySummary = useMemo(() => {
    if (!data?.seat_plan) return null;
    return formatInlineSeatSummary({
      has_seat_plan: true,
      mode: data.seat_plan.mode,
      labs: data.seat_plan.labs,
      my_seats: data.my_seats || [],
    });
  }, [data]);

  const visibleTemplates = useMemo(() => {
    if (configuredTemplates.length <= 1 || activeTab === "ALL") {
      return configuredTemplates;
    }
    return configuredTemplates.filter((tpl) => tpl.lab_code === activeTab);
  }, [configuredTemplates, activeTab]);

  const handleLocateMySeat = () => {
    const firstSeat = data?.my_seats?.[0];
    if (!firstSeat) return;

    if (
      configuredTemplates.length > 1 &&
      activeTab !== "ALL" &&
      activeTab !== firstSeat.lab_code
    ) {
      setActiveTab(firstSeat.lab_code);
    }

    requestAnimationFrame(() => {
      const target =
        mySeatElRef.current ||
        document.querySelector(`[data-seat-pc="${firstSeat.lab_code}-${firstSeat.pc_number}"]`);
      if (target && typeof target.scrollIntoView === "function") {
        const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
        target.scrollIntoView({
          behavior: reducedMotion ? "auto" : "smooth",
          block: "center",
          inline: "center",
        });
      }
    });
  };

  const shareUrlPath = contestId ? `/contest_reminders/${contestId}/seat-plan` : "";

  const handleCopyShareLink = async () => {
    if (!shareUrlPath || typeof window === "undefined") return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${shareUrlPath}`);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Ignore clipboard permission errors silently
    }
  };

  const innerContent = (
    <div className={`${styles.viewerRoot} space-y-5`}>
      {/* Header block */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1.5 pr-8 sm:pr-0">
          <div className="flex flex-wrap items-center gap-2">
            {standalone ? (
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                {contestName ? `${contestName} — Seat Plan` : "Contest Seat Plan"}
              </h1>
            ) : (
              <DialogTitle className="text-xl font-semibold tracking-tight">
                {contestName ? `${contestName} — Seat Plan` : "Contest Seat Plan"}
              </DialogTitle>
            )}
            {data?.seat_plan && (
              <>
                <Badge variant="secondary" className="font-mono text-xs">
                  {data.seat_plan.labs.join(" + ")}
                </Badge>
                <Badge variant="outline" className="text-xs capitalize">
                  {data.seat_plan.mode === "team" ? "Team (3 PCs)" : "Individual"}
                </Badge>
              </>
            )}
          </div>
          {standalone ? (
            <p className="text-sm text-muted-foreground">
              Interactive fixed-PC layout for the configured contest lab(s).
            </p>
          ) : (
            <DialogDescription className="text-sm text-muted-foreground">
              Interactive fixed-PC layout for the configured contest lab(s).
            </DialogDescription>
          )}
        </div>

        {/* Shareable route actions */}
        {shareUrlPath && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCopyShareLink}
              className={`${styles.pressable} gap-1.5`}
            >
              {copiedLink ? (
                <>
                  <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Link2 className="h-4 w-4" aria-hidden="true" />
                  Copy Link
                </>
              )}
            </Button>
            {!standalone && (
              <Button asChild variant="outline" size="sm" className={`${styles.pressable} gap-1.5`}>
                <Link href={shareUrlPath} data-hit-target="true">
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  Full Page
                </Link>
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Loading skeleton */}
      {loading && (
        <div className="space-y-4 py-2" aria-busy="true" aria-label="Loading seat plan">
          <Skeleton className="h-14 w-full rounded-xl" />
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      )}

      {/* Error / Not Found state */}
      {!loading && error && (
        <div role="alert" className={`${styles.errorBox} rounded-xl p-4 space-y-3`}>
          <div className="flex items-start gap-2.5 text-sm">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">
                {notFound ? "Seat plan unavailable" : "Could not load seat plan"}
              </p>
              <p className="mt-0.5 opacity-90">{error}</p>
            </div>
          </div>
          {!notFound && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={loadSeatPlan}
              className={`${styles.pressable} gap-2`}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Try Again
            </Button>
          )}
        </div>
      )}

      {/* Loaded seat plan */}
      {!loading && !error && data?.seat_plan && (
        <div className="space-y-4">
          {/* Logged-in personal or 3-PC team highlight banner */}
          {mySummary && (
            <div
              role="region"
              aria-label="Your assigned seat summary"
              className="flex flex-col gap-3 rounded-xl border-2 border-primary/40 bg-primary/5 p-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="space-y-1.5 min-w-0">
                {mySummary.mode === "individual" ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">
                      <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      Your Seat
                    </span>
                    <span className="font-mono text-sm font-semibold tabular-nums text-foreground">
                      {mySummary.primaryText}
                    </span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-md bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">
                        <Users className="h-3.5 w-3.5" aria-hidden="true" />
                        Your Team
                      </span>
                      <span className="text-sm font-semibold text-foreground">
                        {mySummary.teamTitle}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {mySummary.labGroups.map((group) => (
                        <div key={group.lab_code} className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-medium text-muted-foreground">
                            {group.lab_name}:
                          </span>
                          {group.seats.map((seat) => (
                            <span
                              key={`${group.lab_code}-${seat.pc_number}`}
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-xs font-medium tabular-nums ${
                                seat.access_role === "write"
                                  ? "bg-primary text-primary-foreground"
                                  : "border border-teal-600/40 bg-teal-50 text-teal-900 dark:border-teal-400/50 dark:bg-teal-950/60 dark:text-teal-200"
                              }`}
                            >
                              {seat.access_role === "write" ? (
                                <Pencil className="h-3 w-3 shrink-0" aria-hidden="true" />
                              ) : (
                                <Eye className="h-3 w-3 shrink-0" aria-hidden="true" />
                              )}
                              PC {seat.pc_number} · {seat.roleLabel}
                            </span>
                          ))}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleLocateMySeat}
                className={`${styles.pressable} shrink-0 gap-1.5`}
              >
                <Crosshair className="h-4 w-4" aria-hidden="true" />
                Locate My Seat
              </Button>
            </div>
          )}

          {/* Toolbar: Search + Lab Tabs (only when dual-lab) */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="text"
                aria-label="Search seat plan by roll ID, team name, or PC number"
                placeholder="Search roll ID, team name, or PC (e.g. PC 12)"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                className="min-h-[44px] pl-9 pr-10"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>

            {/* Dual-lab switcher (omitted for single-lab contests so hidden lab is never shown) */}
            {configuredTemplates.length > 1 && (
              <div
                role="tablist"
                aria-label="Configured lab rooms"
                className="inline-flex flex-wrap gap-1.5 rounded-lg border border-border bg-muted/40 p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "ALL"}
                  onClick={() => setActiveTab("ALL")}
                  className={`${styles.pressable} rounded-md px-3 text-xs sm:text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    activeTab === "ALL"
                      ? "bg-card text-foreground shadow-sm border border-border"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Both Labs
                </button>
                {configuredTemplates.map((tpl) => (
                  <button
                    key={tpl.lab_code}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tpl.lab_code}
                    onClick={() => setActiveTab(tpl.lab_code)}
                    className={`${styles.pressable} rounded-md px-3 text-xs sm:text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      activeTab === tpl.lab_code
                        ? "bg-card text-foreground shadow-sm border border-border"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {tpl.lab_name}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            {data.seat_plan.mode === "team" ? (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground">
                    <Pencil className="h-2.5 w-2.5" aria-hidden="true" />
                    Write
                  </span>
                  Primary submission PC (1/team)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded border border-border bg-secondary px-1.5 py-0.5 text-[10px] font-semibold text-secondary-foreground">
                    <Eye className="h-2.5 w-2.5" aria-hidden="true" />
                    Read-only
                  </span>
                  View-only PCs (2/team)
                </span>
              </>
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground">
                  <UserCheck className="h-2.5 w-2.5" aria-hidden="true" />
                  Your Seat
                </span>
                Highlighted when logged in
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded border border-dashed border-border bg-muted/40" />
              Empty PC
            </span>
          </div>

          {/* Configured Lab Grid(s) */}
          <div className="space-y-4">
            {visibleTemplates.map((tpl) => (
              <LabSeatGrid
                key={tpl.lab_code}
                template={tpl}
                mode={data.seat_plan.mode}
                assignments={data.assignments}
                mySeats={data.my_seats}
                searchQuery={searchQuery}
                mySeatRef={mySeatElRef}
              />
            ))}
          </div>

          {configuredTemplates.length === 0 && (
            <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              <MapPin className="mx-auto mb-2 h-6 w-6 opacity-60" aria-hidden="true" />
              No lab layout is configured for this seat plan yet.
            </div>
          )}
        </div>
      )}
    </div>
  );

  if (standalone) {
    return <div className="w-full">{innerContent}</div>;
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={`${styles.viewerDialog} w-[calc(100vw-1.5rem)] max-w-5xl max-h-[92dvh] overflow-y-auto p-5 sm:p-6 bg-card text-foreground border-border`}
      >
        <DialogHeader className="sr-only">
          <DialogTitle>
            {contestName ? `${contestName} — Seat Plan` : "Contest Seat Plan"}
          </DialogTitle>
          <DialogDescription>
            View fixed lab PC seat assignments for this contest.
          </DialogDescription>
        </DialogHeader>
        {innerContent}
      </DialogContent>
    </Dialog>
  );
}

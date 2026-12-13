"use client";

import { Badge } from "@/components/ui/badge";
import { Eye, Monitor, Pencil, UserCheck } from "lucide-react";
import { useMemo } from "react";
import styles from "./SeatPlanViewer.module.css";
import { buildLabSeatCells } from "./seatPlanViewerUtils.mjs";

export default function LabSeatGrid({
  template,
  mode = "individual",
  assignments = [],
  mySeats = [],
  searchQuery = "",
  mySeatRef = null,
}) {
  const grid = useMemo(
    () =>
      buildLabSeatCells({
        template,
        assignments,
        mySeats,
        searchQuery,
      }),
    [template, assignments, mySeats, searchQuery],
  );

  const hasSearch = Boolean(searchQuery && searchQuery.trim().length > 0);
  const firstMySeatPc = useMemo(
    () => grid.cells.find((c) => c.isMySeat)?.pc_number ?? null,
    [grid.cells],
  );

  // Build row-grouped arrays so aisle spacing renders cleanly between columns
  const rowsList = useMemo(() => {
    const byRow = new Map();
    for (const cell of grid.cells) {
      const list = byRow.get(cell.row) || [];
      list.push(cell);
      byRow.set(cell.row, list);
    }
    return Array.from(byRow.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([rowNumber, rowCells]) => ({
        rowNumber,
        cells: rowCells.sort((a, b) => a.col - b.col),
      }));
  }, [grid.cells]);

  const aisleSet = useMemo(() => new Set(grid.aisleAfterCols), [grid.aisleAfterCols]);

  return (
    <section
      aria-labelledby={`lab-grid-heading-${grid.lab_code}`}
      className={`${styles.surface} rounded-xl p-4 space-y-4`}
    >
      {/* Lab header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Monitor className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
          <h3
            id={`lab-grid-heading-${grid.lab_code}`}
            className="text-base font-semibold tracking-tight text-foreground"
          >
            {grid.lab_name}
          </h3>
          <Badge variant="outline" className="font-mono text-xs tabular-nums">
            {grid.lab_code}
          </Badge>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span className="font-mono tabular-nums">
            {grid.occupiedCount} / {grid.totalCount} PCs assigned
          </span>
          {hasSearch && (
            <Badge
              variant={grid.matchCount > 0 ? "default" : "secondary"}
              className="font-mono text-xs tabular-nums"
            >
              {grid.matchCount} match{grid.matchCount === 1 ? "" : "es"}
            </Badge>
          )}
        </div>
      </div>

      {/* Room orientation bar */}
      <div className="rounded-lg border border-dashed border-border bg-muted/40 py-1.5 text-center text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
        Front of Lab · Instructor Desk / Whiteboard
      </div>

      {/* Scrollable fixed-PC grid */}
      <div
        className={`${styles.gridScroll} pb-2`}
        role="region"
        aria-label={`${grid.lab_name} seat map`}
      >
        <div className="inline-flex min-w-full flex-col gap-2.5">
          {rowsList.map(({ rowNumber, cells }) => (
            <div
              key={rowNumber}
              className="flex items-stretch gap-2"
            >
              <div className="flex w-7 shrink-0 items-center justify-center font-mono text-[11px] font-medium tabular-nums text-muted-foreground">
                R{rowNumber}
              </div>
              {cells.map((cell) => {
                const isOccupied = Boolean(cell.assignment);
                const isTeam = mode === "team";
                const isWriteRole = cell.assignment?.access_role === "write";
                const isMyWrite = cell.isMySeat && (!isTeam || cell.myRole === "write");
                const isMyReadOnly = cell.isMySeat && isTeam && cell.myRole === "read_only";
                const dimmed = hasSearch && !cell.isSearchMatch && !cell.isMySeat;
                const attachRef =
                  mySeatRef && firstMySeatPc !== null && cell.pc_number === firstMySeatPc;

                let tileClasses =
                  "border-dashed border-border bg-muted/20 text-muted-foreground";
                if (isMyWrite) {
                  tileClasses =
                    "border-2 border-primary bg-primary/10 text-foreground ring-2 ring-primary/30 shadow-sm";
                } else if (isMyReadOnly) {
                  tileClasses =
                    "border-2 border-teal-600 bg-teal-50/90 text-foreground ring-2 ring-teal-500/25 dark:border-teal-400 dark:bg-teal-950/50";
                } else if (cell.isSearchMatch) {
                  tileClasses =
                    "border-2 border-amber-500 bg-amber-50/90 text-foreground ring-2 ring-amber-500/30 dark:border-amber-400 dark:bg-amber-950/40";
                } else if (isOccupied) {
                  tileClasses = "border-border bg-background text-foreground";
                }

                return (
                  <div
                    key={cell.pc_number}
                    ref={attachRef ? mySeatRef : undefined}
                    data-seat-pc={`${cell.lab_code}-${cell.pc_number}`}
                    data-my-seat={cell.isMySeat ? "true" : undefined}
                    data-search-match={cell.isSearchMatch ? "true" : undefined}
                    className={`${styles.seatTile} ${tileClasses} ${
                      dimmed ? styles.seatDimmed : ""
                    } ${
                      aisleSet.has(cell.col) ? "mr-5" : ""
                    } flex min-h-[82px] w-[112px] shrink-0 flex-col justify-between rounded-lg border p-2 text-left`}
                  >
                    {/* Top row: PC number + Role/Highlight icon */}
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono text-xs font-semibold tabular-nums">
                        PC {cell.pc_number}
                      </span>
                      {cell.isMySeat && !isTeam && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground">
                          <UserCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
                          Your Seat
                        </span>
                      )}
                      {isTeam && isOccupied && (
                        <span
                          className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            isWriteRole
                              ? "bg-primary text-primary-foreground"
                              : "bg-secondary text-secondary-foreground border border-border"
                          }`}
                        >
                          {isWriteRole ? (
                            <Pencil className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                          ) : (
                            <Eye className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                          )}
                          {isWriteRole ? "Write" : "Read-only"}
                        </span>
                      )}
                    </div>

                    {/* Body: assigned label or Empty */}
                    <div className="mt-1.5 min-w-0">
                      {isOccupied ? (
                        isTeam ? (
                          <div className="space-y-0.5">
                            <p
                              title={cell.assignment.team_title}
                              className="line-clamp-2 break-words text-xs font-medium leading-snug"
                            >
                              {cell.assignment.team_title || "Assigned Team"}
                            </p>
                            {cell.isMySeat && (
                              <p className="text-[10px] font-semibold text-primary dark:text-sky-300">
                                Your Team
                              </p>
                            )}
                          </div>
                        ) : (
                          <p
                            title={cell.assignment.mist_id}
                            className="truncate font-mono text-xs font-medium tabular-nums"
                          >
                            {cell.assignment.mist_id}
                          </p>
                        )
                      ) : (
                        <p className="text-[11px] italic text-muted-foreground">Empty</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

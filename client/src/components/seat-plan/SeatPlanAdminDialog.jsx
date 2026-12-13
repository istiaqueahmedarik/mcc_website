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
import { Skeleton } from "@/components/ui/skeleton";
import {
  deleteSeatPlanAction,
  getAdminTeamCollectionsAction,
  getContestSeatPlanDetailAction,
  getSeatPlanTemplatesAction,
  previewSeatPlanAction,
  saveSeatPlanAction,
} from "@/lib/seatPlanAdminActions";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  LayoutGrid,
  Loader2,
  RefreshCw,
  Trash2,
  Upload,
  Users,
  User,
} from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import styles from "./SeatPlanAdminDialog.module.css";
import {
  buildPreviewFingerprint,
  buildSeatPlanTemplateRows,
  buildTemplateFilename,
  DEFAULT_LAB_TEMPLATES,
  formatSeatPlanBadge,
  groupTeamAssignmentsForPreview,
  LAB_OPTIONS,
  labsToSelectionKey,
  MAX_UPLOAD_BYTES,
  normalizeSelectedLabs,
  serializeSeatPlanTemplateCsv,
} from "./seatPlanTemplateExport.mjs";

const DEFAULT_API_ADAPTER = {
  getTemplates: getSeatPlanTemplatesAction,
  getContestDetail: getContestSeatPlanDetailAction,
  getTeamCollections: getAdminTeamCollectionsAction,
  previewSeatPlan: previewSeatPlanAction,
  saveSeatPlan: saveSeatPlanAction,
  deleteSeatPlan: deleteSeatPlanAction,
};

function triggerBrowserDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function SeatPlanAdminDialog({
  open,
  contest,
  existingSummary = null,
  onOpenChange,
  onPublished,
  onDeleted,
  apiAdapter = DEFAULT_API_ADAPTER,
}) {
  const collectionSelectId = useId();
  const fileInputId = useId();
  const fileInputRef = useRef(null);

  const [loadingInit, setLoadingInit] = useState(false);
  const [templates, setTemplates] = useState(DEFAULT_LAB_TEMPLATES);
  const [collections, setCollections] = useState([]);
  const [collectionsError, setCollectionsError] = useState("");
  const [publishedPlan, setPublishedPlan] = useState(null);

  const [mode, setMode] = useState("individual");
  const [labSelection, setLabSelection] = useState("MMG");
  const [teamCollectionId, setTeamCollectionId] = useState("");

  const [selectedFile, setSelectedFile] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [downloadingFormat, setDownloadingFormat] = useState(null);

  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewState, setPreviewState] = useState(null);
  const [previewFingerprint, setPreviewFingerprint] = useState("");

  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);
  const [bannerError, setBannerError] = useState("");
  const [bannerSuccess, setBannerSuccess] = useState("");

  const selectedLabs = useMemo(
    () => normalizeSelectedLabs(labSelection),
    [labSelection],
  );

  const currentFingerprint = useMemo(
    () =>
      buildPreviewFingerprint({
        mode,
        labs: selectedLabs,
        teamCollectionId: mode === "team" ? teamCollectionId : "",
        fileName: selectedFile?.name || "",
        fileSize: selectedFile?.size || 0,
        fileLastModified: selectedFile?.lastModified || 0,
      }),
    [mode, selectedLabs, teamCollectionId, selectedFile],
  );

  const isPreviewStale = Boolean(
    selectedFile &&
      previewState &&
      previewFingerprint &&
      previewFingerprint !== currentFingerprint,
  );

  const hasPublishedPlan = Boolean(
    publishedPlan || existingSummary?.has_seat_plan,
  );

  const publishedBadgeText = useMemo(() => {
    if (publishedPlan) {
      return formatSeatPlanBadge({
        has_seat_plan: true,
        mode: publishedPlan.mode,
        labs: publishedPlan.labs,
      });
    }
    return formatSeatPlanBadge(existingSummary);
  }, [publishedPlan, existingSummary]);

  const templatePcCount = useMemo(() => {
    const { rows } = buildSeatPlanTemplateRows({ mode, labs: selectedLabs, templates });
    return rows.length;
  }, [mode, selectedLabs, templates]);

  const teamBreakdown = useMemo(() => {
    if (mode !== "team" || !previewState?.assignments?.length) return [];
    return groupTeamAssignmentsForPreview(previewState.assignments);
  }, [mode, previewState]);

  const canPublish = Boolean(
    selectedFile &&
      previewState &&
      previewState.valid === true &&
      (!previewState.errors || previewState.errors.length === 0) &&
      !isPreviewStale &&
      !previewLoading &&
      !saving &&
      !deleting,
  );

  // Hydrate templates, existing seat plan, and team collections when dialog opens
  useEffect(() => {
    if (!open || !contest?.id) return;
    let cancelled = false;

    setLoadingInit(true);
    setBannerError("");
    setBannerSuccess("");
    setCollectionsError("");
    setSelectedFile(null);
    setPreviewState(null);
    setPreviewFingerprint("");
    setConfirmRemoveOpen(false);
    if (fileInputRef.current) fileInputRef.current.value = "";

    // Seed initial mode/labs from existingSummary immediately to avoid flicker
    if (existingSummary?.has_seat_plan) {
      setMode(existingSummary.mode === "team" ? "team" : "individual");
      setLabSelection(labsToSelectionKey(existingSummary.labs));
      setTeamCollectionId(existingSummary.team_collection_id || "");
    } else {
      setMode("individual");
      setLabSelection("MMG");
      setTeamCollectionId("");
    }

    (async () => {
      const [tplRes, detailRes, colRes] = await Promise.all([
        apiAdapter.getTemplates(),
        apiAdapter.getContestDetail(contest.id),
        apiAdapter.getTeamCollections(),
      ]);

      if (cancelled) return;

      if (tplRes?.success && Array.isArray(tplRes.templates) && tplRes.templates.length > 0) {
        setTemplates(tplRes.templates);
      }

      if (detailRes?.success && detailRes.seat_plan) {
        setPublishedPlan(detailRes.seat_plan);
        setMode(detailRes.seat_plan.mode === "team" ? "team" : "individual");
        setLabSelection(labsToSelectionKey(detailRes.seat_plan.labs));
        setTeamCollectionId(detailRes.seat_plan.team_collection_id || "");
      } else {
        setPublishedPlan(null);
      }

      if (colRes?.success && Array.isArray(colRes.collections)) {
        setCollections(colRes.collections);
      } else if (colRes?.error) {
        setCollectionsError(colRes.error);
      }

      setLoadingInit(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [open, contest?.id, existingSummary, apiAdapter]);

  const buildUploadFormData = useCallback(
    (file) => {
      const formData = new FormData();
      formData.append("contest_id", String(contest.id));
      formData.append("mode", mode);
      formData.append("labs", JSON.stringify(selectedLabs));
      if (mode === "team" && teamCollectionId) {
        formData.append("team_collection_id", teamCollectionId);
      }
      formData.append("file", file, file.name);
      return formData;
    },
    [contest?.id, mode, selectedLabs, teamCollectionId],
  );

  const runPreview = useCallback(
    async (fileToPreview) => {
      if (!fileToPreview || !contest?.id) return;
      setPreviewLoading(true);
      setBannerError("");
      setBannerSuccess("");

      const fingerprint = buildPreviewFingerprint({
        mode,
        labs: selectedLabs,
        teamCollectionId: mode === "team" ? teamCollectionId : "",
        fileName: fileToPreview.name,
        fileSize: fileToPreview.size,
        fileLastModified: fileToPreview.lastModified,
      });

      try {
        const formData = buildUploadFormData(fileToPreview);
        const res = await apiAdapter.previewSeatPlan(formData);
        setPreviewFingerprint(fingerprint);

        if (!res.success && (!res.errors || res.errors.length === 0)) {
          setPreviewState({
            valid: false,
            summary: null,
            assignments: [],
            errors: [],
          });
          setBannerError(res.error || "Could not preview uploaded file.");
        } else {
          setPreviewState({
            valid: Boolean(res.valid),
            summary: res.summary || null,
            assignments: Array.isArray(res.assignments) ? res.assignments : [],
            errors: Array.isArray(res.errors) ? res.errors : [],
          });
        }
      } catch {
        setBannerError("An unexpected error occurred while previewing the file.");
      } finally {
        setPreviewLoading(false);
      }
    },
    [contest?.id, mode, selectedLabs, teamCollectionId, buildUploadFormData, apiAdapter],
  );

  const handleFileChosen = (file) => {
    if (!file) return;
    setBannerError("");
    setBannerSuccess("");

    const lower = (file.name || "").toLowerCase();
    if (!lower.endsWith(".csv") && !lower.endsWith(".xlsx")) {
      setSelectedFile(null);
      setPreviewState(null);
      setBannerError("Unsupported file type. Please choose a .csv or .xlsx file.");
      return;
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      setSelectedFile(null);
      setPreviewState(null);
      setBannerError("File exceeds the 2 MB maximum upload limit.");
      return;
    }

    setSelectedFile(file);
    runPreview(file);
  };

  const handleDownloadCsvTemplate = () => {
    setDownloadingFormat("csv");
    try {
      const csv = serializeSeatPlanTemplateCsv({
        mode,
        labs: selectedLabs,
        templates,
      });
      const filename = `${buildTemplateFilename({
        contestName: contest?.name,
        mode,
        labs: selectedLabs,
      })}.csv`;
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      triggerBrowserDownload(blob, filename);
    } finally {
      setDownloadingFormat(null);
    }
  };

  const handleDownloadXlsxTemplate = async () => {
    setDownloadingFormat("xlsx");
    setBannerError("");
    try {
      const ExcelJSModule = await import("exceljs");
      const ExcelJS = ExcelJSModule.default || ExcelJSModule;
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet("Seat Plan Template");

      const { headers, rows } = buildSeatPlanTemplateRows({
        mode,
        labs: selectedLabs,
        templates,
      });

      worksheet.addRow(headers);
      rows.forEach((row) => worksheet.addRow(row));

      const headerRow = worksheet.getRow(1);
      headerRow.font = { bold: true };
      headerRow.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFEBF0F4" },
      };

      worksheet.columns = headers.map((header) => ({
        width:
          header === "team_title"
            ? 26
            : header === "mist_id"
              ? 18
              : header === "access_role"
                ? 16
                : 12,
      }));

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const filename = `${buildTemplateFilename({
        contestName: contest?.name,
        mode,
        labs: selectedLabs,
      })}.xlsx`;
      triggerBrowserDownload(blob, filename);
    } catch (error) {
      console.error("XLSX template download failed:", error);
      setBannerError("Could not generate the .xlsx template. You can still download the CSV template.");
    } finally {
      setDownloadingFormat(null);
    }
  };

  const handlePublish = async () => {
    if (!canPublish || !selectedFile) return;
    setSaving(true);
    setBannerError("");
    setBannerSuccess("");

    try {
      const formData = buildUploadFormData(selectedFile);
      const res = await apiAdapter.saveSeatPlan(formData);

      if (!res.success) {
        if (Array.isArray(res.errors) && res.errors.length > 0) {
          setPreviewState({
            valid: false,
            summary: res.summary || previewState?.summary || null,
            assignments: [],
            errors: res.errors,
          });
        }
        setBannerError(res.error || "Could not publish seat plan.");
        return;
      }

      const nextSummary = {
        contest_id: contest.id,
        has_seat_plan: true,
        mode: res.seat_plan?.mode || mode,
        labs: res.seat_plan?.labs || selectedLabs,
        team_collection_id:
          res.seat_plan?.team_collection_id ?? (mode === "team" ? teamCollectionId || null : null),
        updated_at: res.seat_plan?.updated_at || new Date().toISOString(),
      };

      setPublishedPlan(res.seat_plan || nextSummary);
      setBannerSuccess("Seat plan published successfully.");
      onPublished?.(contest.id, nextSummary);
    } catch {
      setBannerError("An unexpected error occurred while publishing the seat plan.");
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmRemove = async () => {
    if (!contest?.id || deleting) return;
    setDeleting(true);
    setBannerError("");
    setBannerSuccess("");

    try {
      const res = await apiAdapter.deleteSeatPlan(contest.id);
      if (!res.success) {
        setBannerError(res.error || "Could not remove seat plan.");
        return;
      }

      setPublishedPlan(null);
      setConfirmRemoveOpen(false);
      setSelectedFile(null);
      setPreviewState(null);
      setPreviewFingerprint("");
      if (fileInputRef.current) fileInputRef.current.value = "";

      onDeleted?.(contest.id);
      onOpenChange?.(false);
    } catch {
      setBannerError("An unexpected error occurred while removing the seat plan.");
    } finally {
      setDeleting(false);
    }
  };

  const isBusy = previewLoading || saving || deleting;

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !isBusy && onOpenChange?.(nextOpen)}>
      <DialogContent
        className={`${styles.dialogRoot} w-[calc(100vw-1.5rem)] max-w-3xl max-h-[92dvh] overflow-y-auto p-5 sm:p-6 bg-card text-foreground border-border`}
      >
        <DialogHeader className="space-y-2 text-left">
          <div className="flex flex-wrap items-center gap-2 pr-8">
            <DialogTitle className="text-xl font-semibold tracking-tight">
              Manage Seat Plan
            </DialogTitle>
            {publishedBadgeText && (
              <Badge variant="secondary" className="font-mono text-xs">
                Published: {publishedBadgeText}
              </Badge>
            )}
          </div>
          <DialogDescription className="text-sm text-muted-foreground">
            {contest?.name ? (
              <>
                Configure fixed lab venues and upload a CSV or Excel (.xlsx) seat map for{" "}
                <span className="font-medium text-foreground">{contest.name}</span>.
              </>
            ) : (
              "Configure fixed lab venues and upload a CSV or Excel (.xlsx) seat map."
            )}
          </DialogDescription>
        </DialogHeader>

        {loadingInit ? (
          <div className="space-y-4 py-4" aria-busy="true" aria-label="Loading seat plan settings">
            <Skeleton className="h-20 w-full rounded-lg" />
            <Skeleton className="h-20 w-full rounded-lg" />
            <Skeleton className="h-32 w-full rounded-lg" />
          </div>
        ) : (
          <div className="space-y-5 pt-1">
            {/* Step 1: Configuration */}
            <section
              aria-labelledby="seat-plan-config-heading"
              className={`${styles.surface} rounded-xl p-4 space-y-4`}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 id="seat-plan-config-heading" className="text-sm font-semibold">
                  1. Mode &amp; Lab Venues
                </h3>
                <span className="font-mono text-xs tabular-nums text-muted-foreground">
                  {templatePcCount} fixed PCs selected
                </span>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                {/* Mode selector */}
                <div className="space-y-2">
                  <span className="block text-xs font-medium text-muted-foreground">
                    Contest Mode
                  </span>
                  <div
                    role="group"
                    aria-label="Contest mode"
                    className="grid grid-cols-2 gap-2"
                  >
                    <button
                      type="button"
                      aria-pressed={mode === "individual"}
                      disabled={isBusy}
                      onClick={() => setMode("individual")}
                      className={`${styles.pressable} flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
                        mode === "individual"
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-background text-foreground hover:bg-muted/60"
                      }`}
                    >
                      <User className="h-4 w-4 shrink-0" aria-hidden="true" />
                      Individual
                    </button>
                    <button
                      type="button"
                      aria-pressed={mode === "team"}
                      disabled={isBusy}
                      onClick={() => setMode("team")}
                      className={`${styles.pressable} flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
                        mode === "team"
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-background text-foreground hover:bg-muted/60"
                      }`}
                    >
                      <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
                      Team (3 PCs)
                    </button>
                  </div>
                </div>

                {/* Lab selector */}
                <div className="space-y-2">
                  <span className="block text-xs font-medium text-muted-foreground">
                    Lab Venue(s)
                  </span>
                  <div
                    role="group"
                    aria-label="Lab venues"
                    className="grid grid-cols-3 gap-2"
                  >
                    {LAB_OPTIONS.map((opt) => {
                      const active = labSelection === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          aria-pressed={active}
                          disabled={isBusy}
                          onClick={() => setLabSelection(opt.key)}
                          className={`${styles.pressable} rounded-lg border px-2 py-2 text-xs sm:text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
                            active
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-background text-foreground hover:bg-muted/60"
                          }`}
                        >
                          {opt.key === "BOTH" ? "Both" : opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Optional Team Collection picker in Team mode */}
              {mode === "team" && (
                <div className="space-y-2 border-t border-border pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor={collectionSelectId}
                      className="text-xs font-medium text-muted-foreground"
                    >
                      Linked Team Collection (Optional)
                    </label>
                    <span className="text-xs text-muted-foreground">
                      Each team must have 1 write + 2 read-only PCs
                    </span>
                  </div>
                  <select
                    id={collectionSelectId}
                    value={teamCollectionId}
                    disabled={isBusy}
                    onChange={(event) => setTeamCollectionId(event.target.value)}
                    className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="">None (match by team title only)</option>
                    {collections.map((col) => {
                      const title = col.title || col.room_name || "Untitled Collection";
                      const status = col.finalized ? "Finalized" : col.is_open ? "Open" : "Closed";
                      return (
                        <option key={col.id} value={col.id}>
                          {title} ({status})
                        </option>
                      );
                    })}
                  </select>
                  {collectionsError && (
                    <p className="text-xs text-amber-700 dark:text-amber-300">
                      Could not load team collections: {collectionsError}
                    </p>
                  )}
                </div>
              )}
            </section>

            {/* Step 2: Fixed-PC Template Download */}
            <section
              aria-labelledby="seat-plan-template-heading"
              className={`${styles.surface} rounded-xl p-4 space-y-3`}
            >
              <div>
                <h3 id="seat-plan-template-heading" className="text-sm font-semibold">
                  2. Download Fixed-PC Template
                </h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Pre-populated with fixed PC numbers for{" "}
                  <span className="font-mono text-foreground">{selectedLabs.join(" + ")}</span>{" "}
                  and required columns (
                  <code className="font-mono text-[11px] text-foreground">
                    {mode === "team"
                      ? "lab, pc_number, team_title, access_role"
                      : "lab, pc_number, mist_id"}
                  </code>
                  ).
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={downloadingFormat !== null}
                  onClick={handleDownloadXlsxTemplate}
                  className={`${styles.pressable} gap-2`}
                >
                  {downloadingFormat === "xlsx" ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                  )}
                  Download XLSX Template
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={downloadingFormat !== null}
                  onClick={handleDownloadCsvTemplate}
                  className={`${styles.pressable} gap-2`}
                >
                  {downloadingFormat === "csv" ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Download className="h-4 w-4" aria-hidden="true" />
                  )}
                  Download CSV Template
                </Button>
              </div>
            </section>

            {/* Step 3: Upload & Preview */}
            <section
              aria-labelledby="seat-plan-upload-heading"
              className={`${styles.surface} rounded-xl p-4 space-y-4`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 id="seat-plan-upload-heading" className="text-sm font-semibold">
                    3. Upload &amp; Preview Seat Map
                  </h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Upload a filled <code className="font-mono">.csv</code> or{" "}
                    <code className="font-mono">.xlsx</code> file (max 2 MB, up to 500 rows).
                  </p>
                </div>
                {selectedFile && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isBusy}
                    onClick={() => runPreview(selectedFile)}
                    className={`${styles.pressable} gap-2`}
                  >
                    <RefreshCw
                      className={`h-4 w-4 ${previewLoading ? "animate-spin" : ""}`}
                      aria-hidden="true"
                    />
                    Re-run Preview
                  </Button>
                )}
              </div>

              {/* Dropzone */}
              <div
                onDragOver={(event) => {
                  event.preventDefault();
                  if (!isBusy) setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(event) => {
                  event.preventDefault();
                  setIsDragging(false);
                  if (isBusy) return;
                  const dropped = event.dataTransfer?.files?.[0];
                  if (dropped) handleFileChosen(dropped);
                }}
                className={`rounded-xl border-2 border-dashed p-5 text-center transition-colors ${
                  isDragging
                    ? "border-primary bg-primary/5"
                    : "border-border bg-muted/25 hover:border-foreground/30"
                }`}
              >
                <input
                  ref={fileInputRef}
                  id={fileInputId}
                  type="file"
                  accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  disabled={isBusy}
                  onChange={(event) => {
                    const picked = event.target.files?.[0];
                    if (picked) handleFileChosen(picked);
                  }}
                  className="sr-only"
                />
                <Upload
                  className="mx-auto mb-2 h-6 w-6 text-muted-foreground"
                  aria-hidden="true"
                />
                <p className="text-sm font-medium text-foreground">
                  {selectedFile ? selectedFile.name : "Drop a CSV or Excel file here"}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {selectedFile
                    ? `${(selectedFile.size / 1024).toFixed(1)} KB selected`
                    : "or choose a file from your computer"}
                </p>
                <div className="mt-3">
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={isBusy}
                    onClick={() => fileInputRef.current?.click()}
                    className={styles.pressable}
                  >
                    {selectedFile ? "Choose Another File" : "Select CSV / XLSX File"}
                  </Button>
                </div>
              </div>

              {/* Loading indicator */}
              {previewLoading && (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground"
                >
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Validating uploaded seat plan against {selectedLabs.join(" + ")} fixed PCs…
                </div>
              )}

              {/* Stale preview notice */}
              {isPreviewStale && !previewLoading && (
                <div
                  role="status"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/40 dark:text-amber-200"
                >
                  <span>
                    Configuration changed since the last preview. Re-run preview before publishing.
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isBusy}
                    onClick={() => runPreview(selectedFile)}
                    className={styles.pressable}
                  >
                    Re-run Preview
                  </Button>
                </div>
              )}

              {/* General / Transport error */}
              {bannerError && (
                <div
                  role="alert"
                  className={`${styles.errorBox} flex items-start gap-2.5 rounded-lg p-3.5 text-sm`}
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{bannerError}</span>
                </div>
              )}

              {/* Success notice */}
              {bannerSuccess && (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex items-start gap-2.5 rounded-lg border border-emerald-300 bg-emerald-50 p-3.5 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{bannerSuccess}</span>
                </div>
              )}

              {/* Row-level validation errors */}
              {previewState && !previewLoading && previewState.errors?.length > 0 && (
                <div
                  role="alert"
                  className={`${styles.errorBox} rounded-xl p-4 space-y-2.5`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-semibold text-sm">
                      <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>
                        {previewState.errors.length} validation error
                        {previewState.errors.length === 1 ? "" : "s"} found
                      </span>
                    </div>
                    <span className="text-xs opacity-90">
                      Fix and re-upload to enable publishing
                    </span>
                  </div>
                  <ul
                    className={`${styles.scrollRegion} max-h-52 space-y-1.5 pr-1 text-xs sm:text-sm`}
                  >
                    {previewState.errors.map((err, idx) => (
                      <li
                        key={`${err.row}-${err.column || "err"}-${idx}`}
                        className="flex flex-wrap items-baseline gap-2 rounded-md bg-background/70 px-2.5 py-1.5 dark:bg-background/40"
                      >
                        <span className="font-mono text-xs font-semibold tabular-nums">
                          Row {err.row}
                        </span>
                        {err.column && (
                          <span className="rounded border border-current/30 px-1.5 py-0.5 font-mono text-[11px]">
                            {err.column}
                          </span>
                        )}
                        <span className="min-w-0 flex-1 break-words">{err.message}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Valid preview summary & breakdown */}
              {previewState &&
                !previewLoading &&
                previewState.valid &&
                previewState.summary && (
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 text-sm font-medium text-emerald-800 dark:text-emerald-300">
                      <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>
                        Validation passed — ready to publish{" "}
                        {previewState.summary.total_pcs} seat
                        {previewState.summary.total_pcs === 1 ? "" : "s"}.
                      </span>
                    </div>

                    {/* Lab & Role summary metrics */}
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      <div className="rounded-lg border border-border bg-muted/30 p-3">
                        <p className="text-xs text-muted-foreground">Total PCs</p>
                        <p className="mt-1 font-mono text-xl font-semibold tabular-nums">
                          {previewState.summary.total_pcs}
                        </p>
                      </div>
                      {selectedLabs.map((labCode) => (
                        <div
                          key={labCode}
                          className="rounded-lg border border-border bg-muted/30 p-3"
                        >
                          <p className="text-xs text-muted-foreground">{labCode} Lab</p>
                          <p className="mt-1 font-mono text-xl font-semibold tabular-nums">
                            {previewState.summary.by_lab?.[labCode] ?? 0}
                          </p>
                        </div>
                      ))}
                      {mode === "team" && (
                        <>
                          <div className="rounded-lg border border-border bg-muted/30 p-3">
                            <p className="text-xs text-muted-foreground">Teams</p>
                            <p className="mt-1 font-mono text-xl font-semibold tabular-nums">
                              {previewState.summary.teams_count ?? teamBreakdown.length}
                            </p>
                          </div>
                          <div className="rounded-lg border border-border bg-muted/30 p-3">
                            <p className="text-xs text-muted-foreground">Write / Read-only</p>
                            <p className="mt-1 font-mono text-lg font-semibold tabular-nums">
                              {previewState.summary.write_count}W /{" "}
                              {previewState.summary.read_only_count}R
                            </p>
                          </div>
                        </>
                      )}
                    </div>

                    {/* Team breakdown table */}
                    {mode === "team" && teamBreakdown.length > 0 && (
                      <div className="space-y-2">
                        <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          Per-Team Write vs. Read-only Breakdown
                        </h4>
                        <div
                          className={`${styles.scrollRegion} max-h-56 rounded-lg border border-border`}
                        >
                          <table className="w-full min-w-[460px] border-collapse text-left text-xs sm:text-sm">
                            <thead className="sticky top-0 border-b border-border bg-muted/80 text-xs text-muted-foreground">
                              <tr>
                                <th className="px-3 py-2 font-medium">Team</th>
                                <th className="px-3 py-2 font-medium">Write PC (1)</th>
                                <th className="px-3 py-2 font-medium">Read-only PCs (2)</th>
                                <th className="px-3 py-2 text-right font-medium">Count</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                              {teamBreakdown.map((team) => (
                                <tr key={team.team_title}>
                                  <td className="px-3 py-2 font-medium text-foreground">
                                    {team.team_title}
                                  </td>
                                  <td className="px-3 py-2 font-mono text-xs tabular-nums">
                                    {team.write_seats.map((seat) => (
                                      <Badge
                                        key={seat}
                                        variant="default"
                                        className="mr-1 font-mono text-[11px]"
                                      >
                                        {seat}
                                      </Badge>
                                    ))}
                                  </td>
                                  <td className="px-3 py-2 font-mono text-xs tabular-nums">
                                    <div className="flex flex-wrap gap-1">
                                      {team.read_only_seats.map((seat) => (
                                        <Badge
                                          key={seat}
                                          variant="secondary"
                                          className="font-mono text-[11px]"
                                        >
                                          {seat}
                                        </Badge>
                                      ))}
                                    </div>
                                  </td>
                                  <td className="px-3 py-2 text-right font-mono text-xs tabular-nums text-muted-foreground">
                                    {team.write_count}W / {team.read_only_count}R
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {/* Individual preview sample */}
                    {mode === "individual" && previewState.assignments.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span className="font-semibold uppercase tracking-wide">
                            Seat Assignments Preview
                          </span>
                          <span>
                            Showing {Math.min(previewState.assignments.length, 25)} of{" "}
                            {previewState.assignments.length}
                          </span>
                        </div>
                        <div
                          className={`${styles.scrollRegion} max-h-52 rounded-lg border border-border`}
                        >
                          <table className="w-full min-w-[360px] border-collapse text-left text-xs sm:text-sm">
                            <thead className="sticky top-0 border-b border-border bg-muted/80 text-xs text-muted-foreground">
                              <tr>
                                <th className="px-3 py-2 font-medium">Lab</th>
                                <th className="px-3 py-2 font-medium">PC</th>
                                <th className="px-3 py-2 font-medium">Student ID</th>
                                <th className="px-3 py-2 text-right font-medium">Role</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                              {previewState.assignments.slice(0, 25).map((seat) => (
                                <tr key={`${seat.lab_code}-${seat.pc_number}`}>
                                  <td className="px-3 py-2 font-mono text-xs">{seat.lab_code}</td>
                                  <td className="px-3 py-2 font-mono text-xs tabular-nums">
                                    PC-{String(seat.pc_number).padStart(2, "0")}
                                  </td>
                                  <td className="px-3 py-2 font-mono text-xs tabular-nums">
                                    {seat.mist_id}
                                  </td>
                                  <td className="px-3 py-2 text-right">
                                    <Badge variant="outline" className="font-mono text-[11px]">
                                      {seat.access_role}
                                    </Badge>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                )}
            </section>

            {/* Remove confirmation prompt */}
            {confirmRemoveOpen && hasPublishedPlan && (
              <div
                role="alertdialog"
                aria-labelledby="remove-seat-plan-title"
                className={`${styles.errorBox} rounded-xl p-4 space-y-3`}
              >
                <div className="space-y-1">
                  <h4 id="remove-seat-plan-title" className="text-sm font-semibold">
                    Remove seat plan for &ldquo;{contest?.name}&rdquo;?
                  </h4>
                  <p className="text-xs sm:text-sm opacity-90">
                    This permanently deletes the published seat plan and all PC assignments for this
                    contest. Participants will no longer see seat assignments on contest reminders.
                  </p>
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={deleting}
                    onClick={() => setConfirmRemoveOpen(false)}
                    className={styles.pressable}
                  >
                    Keep Seat Plan
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={deleting}
                    onClick={handleConfirmRemove}
                    className={`${styles.pressable} gap-2`}
                  >
                    {deleting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        Removing…
                      </>
                    ) : (
                      <>
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        Confirm Remove
                      </>
                    )}
                  </Button>
                </div>
              </div>
            )}

            {/* Footer actions */}
            <div className="flex flex-col-reverse gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                {hasPublishedPlan && !confirmRemoveOpen && (
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={isBusy}
                    onClick={() => setConfirmRemoveOpen(true)}
                    className={`${styles.pressable} gap-2 text-red-700 hover:bg-red-50 hover:text-red-800 dark:text-red-300 dark:hover:bg-red-950/50 dark:hover:text-red-200`}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    Remove Seat Plan
                  </Button>
                )}
              </div>

              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={isBusy}
                  onClick={() => onOpenChange?.(false)}
                  className={styles.pressable}
                >
                  Close
                </Button>
                <Button
                  type="button"
                  disabled={!canPublish}
                  onClick={handlePublish}
                  className={`${styles.pressable} gap-2`}
                >
                  {saving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Publishing…
                    </>
                  ) : (
                    <>
                      <LayoutGrid className="h-4 w-4" aria-hidden="true" />
                      {hasPublishedPlan ? "Replace Seat Plan" : "Publish Seat Plan"}
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

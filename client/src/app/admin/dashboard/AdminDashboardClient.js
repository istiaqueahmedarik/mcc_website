"use client";

import { useQueries, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Mail, RefreshCw } from "lucide-react";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import ProgressLink from "@/components/ProgressLink";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { verificationRequest } from "@/lib/verification-api";

const queues = [
  { key: "users", label: "Account review", path: "auth/user/pendings", empty: "No account reviews are pending." },
  { key: "codeforces", label: "Codeforces", path: "user/cf/pending", provider: "cf", field: "cf_id", empty: "No Codeforces handles are pending." },
  { key: "vjudge", label: "VJudge", path: "user/vjudge/pending", provider: "vjudge", field: "vjudge_id", empty: "No VJudge usernames are pending." },
];

const queueKey = (queue) => ["admin-verification", "queue", queue.key];
const focusRing = "rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
const storageBase = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");

function HandleLink({ provider, handle }) {
  if (!handle) return null;
  const codeforces = provider === "cf";
  const base = codeforces ? "https://codeforces.com/profile/" : "https://vjudge.net/user/";
  return (
    <a
      href={base + encodeURIComponent(handle)}
      target="_blank"
      rel="noreferrer"
      className={`inline-flex min-h-11 max-w-full items-center gap-1.5 break-all font-mono text-sm text-primary underline underline-offset-4 ${focusRing}`}
      aria-label={`${codeforces ? "Codeforces" : "VJudge"} profile for ${handle} (opens in a new tab)`}
    >
      {handle} <ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
    </a>
  );
}

function SignupHandles({ row }) {
  return (
    <dl className="flex flex-wrap gap-x-5">
      <div className="flex min-w-0 flex-wrap items-center gap-x-2">
        <dt className="text-sm text-muted-foreground">Codeforces</dt>
        <dd className="min-w-0"><HandleLink provider="cf" handle={row.signup_cf_id} /></dd>
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-x-2">
        <dt className="text-sm text-muted-foreground">VJudge</dt>
        <dd className="min-w-0"><HandleLink provider="vjudge" handle={row.signup_vjudge_id} /></dd>
      </div>
    </dl>
  );
}

function reviewBody(queue, row, approved) {
  if (queue.provider) {
    return { user_id: row.id, handle: row[queue.field], verified: approved };
  }
  return {
    userId: row.id,
    reviewType: row.review_type,
    reviewedName: row.full_name,
    ...(approved && row.signup_cf_id ? {
      signupReview: {
        cf_id: row.signup_cf_id,
        vjudge_id: row.signup_vjudge_id,
        full_name: row.full_name,
        mist_id: row.mist_id,
        mist_id_card: row.mist_id_card,
      },
    } : {}),
  };
}

function successMessage(queue, row, approved) {
  if (queue.provider) {
    if (!approved && row.replacement) return "Replacement rejected. The verified handle stays active.";
    return `${queue.label} ${approved ? "verified" : "rejected"}.`;
  }
  if (row.review_type === "profile_change") return approved ? "Profile update approved." : "Profile update rejected. Account retained.";
  if (!approved) return "Signup rejected.";
  return row.signup_cf_id ? "Account approved and both handles verified." : "Account approved.";
}

export default function AdminDashboardClient() {
  const searchParams = useSearchParams();
  const selected = queues.find((queue) => queue.key === searchParams.get("tab")) ?? queues[0];
  const queryClient = useQueryClient();
  const queries = useQueries({
    queries: queues.map((queue) => ({
      queryKey: queueKey(queue),
      queryFn: async ({ signal }) => {
        const data = await verificationRequest(queue.path, { signal });
        if (!Array.isArray(data.result)) throw new Error("Unable to load this queue. Try again.");
        return data;
      },
    })),
  });
  const [review, setReview] = useState(null);
  const [reviewError, setReviewError] = useState(null);
  const [busy, setBusy] = useState({});
  const inFlight = useRef(new Set());
  const reviewTrigger = useRef(null);
  const queueHeading = useRef(null);
  const accountQuery = queries[0];
  const setupRequired = accountQuery.data?.setup_required === true;

  function selectTab(key) {
    const url = new URL(window.location.href);
    url.searchParams.set("tab", key);
    window.history.pushState(null, "", url);
  }

  function openReview(queue, row, mode, trigger) {
    reviewTrigger.current = trigger;
    setReviewError(null);
    setReview({ queue, row, mode });
  }

  async function decide(queue, row, approved, trigger) {
    const key = `${queue.key}:${row.id}`;
    if (inFlight.current.has(key)) return;
    inFlight.current.add(key);
    setBusy((previous) => ({ ...previous, [key]: approved ? "approve" : "reject" }));
    if (!trigger) setReviewError(null);

    try {
      const path = queue.provider ? `user/${queue.provider}/verify` : `auth/user/${approved ? "accept" : "reject"}`;
      const response = await verificationRequest(path, { body: reviewBody(queue, row, approved) });
      const result = queue.provider ? response.result : response.result?.[0];
      if (result?.id !== row.id) throw new Error("The verification service returned an unexpected response. Refresh this queue.");

      const affected = !approved && row.review_type === "signup" ? queues : [queue];
      await Promise.all(affected.map((item) => queryClient.cancelQueries({ queryKey: queueKey(item) })));
      for (const item of affected) {
        queryClient.setQueryData(queueKey(item), (data) => data && {
          ...data,
          result: data.result.filter((entry) => entry.id !== row.id),
        });
      }

      if (trigger) {
        requestAnimationFrame(() => {
          if (document.activeElement === document.body || document.activeElement === trigger) {
            queueHeading.current?.focus({ preventScroll: true });
          }
        });
      } else {
        setReview(null);
      }
      toast.success(successMessage(queue, row, approved));
    } catch (error) {
      if (trigger) toast.error(error.message);
      else setReviewError(error);
      if (error.code === "REVIEW_STALE") void queryClient.invalidateQueries({ queryKey: queueKey(queue) });
    } finally {
      inFlight.current.delete(key);
      setBusy((previous) => {
        const next = { ...previous };
        delete next[key];
        return next;
      });
    }
  }

  const dialogBusy = review && busy[`${review.queue.key}:${review.row.id}`];
  const profileReview = review?.row.review_type === "profile_change";
  const combinedSignup = Boolean(review?.row.signup_cf_id);
  const canReject = review?.queue.provider || combinedSignup || profileReview;
  const rejecting = review?.mode === "reject";
  const stale = reviewError?.code === "REVIEW_STALE";

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-3xl font-semibold tracking-tight">Verification</h1>
          <p className="text-sm text-muted-foreground">Review new accounts, profile changes, and judge handles.</p>
        </div>
        <Button asChild variant="outline" className="min-h-11 touch-manipulation">
          <ProgressLink href="/profile#verification-email-settings">
            <Mail aria-hidden="true" /> Email settings
          </ProgressLink>
        </Button>
      </header>

      {setupRequired && (
        <div role="status" className="space-y-1 rounded-md border bg-muted/40 p-4 text-sm">
          <p className="font-medium">Verification setup required</p>
          <p className="text-muted-foreground">Apply the admin verification migrations to finish setup. Existing requests are available below.</p>
        </div>
      )}

      <Tabs value={selected.key} onValueChange={selectTab} activationMode="manual">
        <TabsList aria-label="Verification queues" className="grid h-auto w-full max-w-xl grid-cols-3">
          {queues.map((queue, index) => (
            <TabsTrigger key={queue.key} value={queue.key} className="min-h-11 gap-1 px-1 text-xs motion-reduce:transition-none sm:gap-2 sm:text-sm">
              {queue.label}
              {queries[index].data && (
                <span className="rounded-full bg-secondary px-1.5 text-xs tabular-nums text-secondary-foreground">
                  {queries[index].data.result.length}
                </span>
              )}
            </TabsTrigger>
          ))}
        </TabsList>
        {queues.map((queue, index) => {
          const query = queries[index];
          const rows = query.data?.result;
          return (
            <TabsContent key={queue.key} value={queue.key} className="mt-4">
              <Card>
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
                  <h2 ref={queue.key === selected.key ? queueHeading : undefined} tabIndex={-1}
                    id={`queue-${queue.key}`} className={`text-lg font-semibold ${focusRing}`}>
                    {queue.provider ? `${queue.label} verification` : "Pending account reviews"}
                  </h2>
                  <Button type="button" variant="outline" className="min-h-11 touch-manipulation"
                    disabled={query.isFetching} onClick={() => {
                      void query.refetch();
                      if (setupRequired && queue.provider) void accountQuery.refetch();
                    }}>
                    <RefreshCw aria-hidden="true" /> {query.isFetching && !query.isPending ? "Refreshing…" : "Refresh"}
                  </Button>
                </CardHeader>
                <CardContent className="space-y-4">
                  {query.isError && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{query.error.message}</p>}
                  {query.isPending && (
                    <div role="status" aria-label={`Loading ${queue.label}`} className="space-y-3">
                      <Skeleton className="h-24 motion-reduce:animate-none" />
                      <Skeleton className="h-24 motion-reduce:animate-none" />
                    </div>
                  )}
                  {rows?.length === 0 && <p className="rounded-md border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">{queue.empty}</p>}
                  {Boolean(rows?.length) && (
                    <ul aria-labelledby={`queue-${queue.key}`} className="divide-y rounded-md border">
                      {rows.map((row) => {
                        const name = row.full_name || row.email;
                        const action = busy[`${queue.key}:${row.id}`];
                        return (
                          <li key={row.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="break-all font-medium">{name}</h3>
                                {row.review_type === "profile_change" && <Badge variant="secondary">Profile update</Badge>}
                              </div>
                              {row.email !== name && <p className="break-all text-sm text-muted-foreground">{row.email}</p>}
                              {row.signup_cf_id && <SignupHandles row={row} />}
                              {queue.provider && <HandleLink provider={queue.provider} handle={row[queue.field]} />}
                            </div>
                            <div className="flex shrink-0 flex-wrap gap-2">
                              {queue.provider ? (
                                <>
                                  <Button type="button" className="min-h-11 touch-manipulation" disabled={Boolean(action)}
                                    aria-label={`Verify ${queue.label} for ${name}`}
                                    onClick={(event) => void decide(queue, row, true, event.currentTarget)}>
                                    {action === "approve" ? "Verifying…" : "Verify"}
                                  </Button>
                                  <Button type="button" variant="outline" className="min-h-11 touch-manipulation" disabled={Boolean(action)}
                                    aria-label={`Reject ${queue.label} for ${name}`}
                                    onClick={(event) => openReview(queue, row, "reject", event.currentTarget)}>
                                    Reject
                                  </Button>
                                </>
                              ) : (
                                <Button type="button" variant="outline" className="min-h-11 touch-manipulation" disabled={Boolean(action)}
                                  aria-label={`Review ${name}`} onClick={(event) => openReview(queue, row, "inspect", event.currentTarget)}>
                                  Review
                                </Button>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          );
        })}
      </Tabs>

      <Dialog open={Boolean(review)} onOpenChange={(open) => { if (!open && !dialogBusy) setReview(null); }}>
        {review && (
          <DialogContent
            className="w-[calc(100%-2rem)] max-w-lg rounded-lg motion-reduce:animate-none [&>button]:-right-0.5 [&>button]:top-0 [&>button]:flex [&>button]:size-11 [&>button]:items-center [&>button]:justify-center"
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              const trigger = reviewTrigger.current;
              if (trigger?.isConnected) trigger.focus({ preventScroll: true });
              else queueHeading.current?.focus({ preventScroll: true });
            }}
          >
            <DialogHeader className="pr-4">
              <DialogTitle>
                {rejecting ? (review.queue.provider ? `Reject ${review.queue.label} request?` : profileReview ? "Reject profile update?" : "Reject this signup?")
                  : profileReview ? "Review profile update" : combinedSignup ? "Review signup" : "Review account"}
              </DialogTitle>
              <DialogDescription>
                {rejecting ? (review.queue.provider ? (review.row.replacement ? "The member’s verified handle stays active." : "This clears the submitted handle. The member can submit it again.")
                  : profileReview ? "The prior name is restored and the account stays active." : "This removes the application. The applicant can register again.")
                  : profileReview ? "Check the proposed name before approving the update."
                    : combinedSignup ? "Check the MIST ID card and both judge profiles before approving."
                      : "Check the applicant’s MIST ID card before approving."}
              </DialogDescription>
            </DialogHeader>

            <div className="min-w-0 space-y-2">
              <p className="break-all font-medium">{review.row.full_name || review.row.email}</p>
              <p className="break-all text-sm text-muted-foreground">{review.row.email}</p>
              {review.queue.provider && <HandleLink provider={review.queue.provider} handle={review.row[review.queue.field]} />}
              {profileReview && (
                <dl className="space-y-1 text-sm text-muted-foreground">
                  <dt className="font-medium">Previous name</dt>
                  <dd className="break-all">{review.row.prior_full_name || "Not provided"}</dd>
                </dl>
              )}
              {!rejecting && !profileReview && (
                <>
                  <p className="break-words text-sm text-muted-foreground">
                    MIST ID {review.row.mist_id || "not provided"}{review.row.batch_name && ` · ${review.row.batch_name}`}
                  </p>
                  {combinedSignup && <SignupHandles row={review.row} />}
                  {review.row.mist_id_card ? (
                    <Image src={review.row.mist_id_card} alt="Submitted MIST student ID card" width={600} height={400}
                      unoptimized={Boolean(storageBase && review.row.mist_id_card.startsWith(`${storageBase}/storage/v1/object/public/`))}
                      referrerPolicy="no-referrer" className="max-h-80 w-full rounded-md border bg-muted object-contain" />
                  ) : <p className="text-sm text-muted-foreground">MIST ID card unavailable.</p>}
                </>
              )}
            </div>
            {reviewError && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{reviewError.message}</p>}
            <DialogFooter className="gap-2 sm:gap-0">
              {stale ? (
                <Button type="button" className="min-h-11" onClick={() => setReview(null)}>Back to queue</Button>
              ) : (
                <>
                  {canReject && <Button type="button" variant="outline" className="min-h-11 touch-manipulation" disabled={Boolean(dialogBusy)}
                    onClick={() => {
                      setReviewError(null);
                      if (!rejecting) setReview({ ...review, mode: "reject" });
                      else if (!review.queue.provider) setReview({ ...review, mode: "inspect" });
                      else setReview(null);
                    }}>
                    {rejecting ? "Cancel" : "Reject"}
                  </Button>}
                  <Button type="button" variant={rejecting ? "destructive" : "default"} className="min-h-11 touch-manipulation"
                    disabled={Boolean(dialogBusy)} onClick={() => void decide(review.queue, review.row, !rejecting)}>
                    {dialogBusy ? (rejecting ? "Rejecting…" : "Approving…")
                      : rejecting ? "Confirm rejection"
                        : profileReview ? "Approve update" : combinedSignup ? "Approve account and handles" : "Approve account"}
                  </Button>
                </>
              )}
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </main>
  );
}

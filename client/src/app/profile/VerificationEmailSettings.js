"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { verificationRequest } from "@/lib/verification-api";

const settingsPath = "auth/user/verification-email";
const settingsKey = ["admin-verification", "email-settings"];

export default function VerificationEmailSettings() {
  const [draft, setDraft] = useState(null);
  const queryClient = useQueryClient();
  const settings = useQuery({
    queryKey: settingsKey,
    queryFn: ({ signal }) => verificationRequest(settingsPath, { signal }),
    retry: false,
  });
  const save = useMutation({
    mutationFn: (email) => verificationRequest(settingsPath, { body: { notification_email: email } }),
    onSuccess: async (result) => {
      await queryClient.cancelQueries({ queryKey: settingsKey });
      queryClient.setQueryData(settingsKey, result);
      setDraft(null);
    },
  });

  const savedEmail = settings.data?.notification_email ?? "";
  const email = draft ?? savedEmail;
  return (
    <section id="verification-email-settings" aria-labelledby="verification-email-heading" className="scroll-mt-24">
      <Card>
        <CardHeader>
          <h2 id="verification-email-heading" className="text-lg font-semibold">Verification email settings</h2>
          <p className="text-sm text-muted-foreground">
            Send account, profile, Codeforces, and VJudge review alerts to one shared inbox.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          {settings.isPending && (
            <Skeleton className="h-24 max-w-xl motion-reduce:animate-none" role="status" aria-label="Loading email settings" />
          )}
          {settings.isError && (
            <div className="space-y-2">
              <p role="alert" className="text-sm text-red-700 dark:text-red-300">{settings.error.message}</p>
              <Button type="button" variant="outline" className="min-h-11" disabled={settings.isFetching} onClick={() => settings.refetch()}>Try again</Button>
            </div>
          )}
          {settings.data && (
            <form className="max-w-xl space-y-3" onSubmit={(event) => {
              event.preventDefault();
              if (!save.isPending && email.trim() !== savedEmail) save.mutate(email.trim() || null);
            }}>
              <div className="space-y-2">
                <Label htmlFor="verification-email">Recipient email</Label>
                <Input id="verification-email" name="notification_email" type="email" autoComplete="email" maxLength={254}
                  value={email} disabled={save.isPending} aria-describedby={save.isError ? "verification-email-help verification-email-error" : "verification-email-help"}
                  aria-invalid={save.isError || undefined} className="min-h-11"
                  onChange={(event) => { setDraft(event.target.value); save.reset(); }} />
                <p id="verification-email-help" className="text-sm text-muted-foreground">Leave blank to pause delivery. Pending alerts stay queued.</p>
                {save.isError && <p id="verification-email-error" role="alert" className="text-sm text-red-700 dark:text-red-300">{save.error.message}</p>}
              </div>
              {settings.data.sender_configured === false && (
                <p className="text-sm text-muted-foreground">Alerts stay queued until the server email sender is configured.</p>
              )}
              {save.isSuccess && <p role="status" className="text-sm font-medium">{savedEmail ? "Recipient saved." : "Email delivery paused."}</p>}
              <Button type="submit" className="min-h-11 touch-manipulation" disabled={save.isPending || email.trim() === savedEmail}>
                {save.isPending ? "Saving…" : "Save settings"}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

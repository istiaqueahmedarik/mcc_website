"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Mail } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { verificationRequest } from "./verification-api";

const settingsPath = "auth/user/verification-email";
const settingsKey = ["admin-verification", "email-settings"];

export default function VerificationEmailSettings() {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(null);
  const [saved, setSaved] = useState(false);
  const queryClient = useQueryClient();
  const settings = useQuery({
    queryKey: settingsKey,
    queryFn: ({ signal }) => verificationRequest(settingsPath, { signal }),
    enabled: open,
    staleTime: 0,
    retry: false,
  });
  const save = useMutation({
    mutationFn: (email) => verificationRequest(settingsPath, { body: { notification_email: email } }),
    onSuccess: async (result) => {
      await queryClient.cancelQueries({ queryKey: settingsKey });
      queryClient.setQueryData(settingsKey, result);
      setDraft(null);
      setSaved(true);
    },
  });

  function changeOpen(next) {
    if (save.isPending) return;
    setOpen(next);
    setDraft(null);
    setSaved(false);
    save.reset();
  }

  const email = draft ?? settings.data?.notification_email ?? "";
  const savedEmail = settings.data?.notification_email ?? "";
  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="min-h-11 touch-manipulation">
          <Mail aria-hidden="true" /> Email settings
        </Button>
      </DialogTrigger>
      <DialogContent className="w-[calc(100%-2rem)] max-w-md rounded-lg motion-reduce:animate-none [&>button]:-right-0.5 [&>button]:top-0 [&>button]:flex [&>button]:size-11 [&>button]:items-center [&>button]:justify-center">
        <DialogHeader className="pr-4">
          <DialogTitle>Email settings</DialogTitle>
          <DialogDescription>Send new verification requests to one shared inbox.</DialogDescription>
        </DialogHeader>
        {settings.isPending ? (
          <Skeleton className="h-20 motion-reduce:animate-none" role="status" aria-label="Loading email settings" />
        ) : settings.isError && !settings.data ? (
          <div className="space-y-3">
            <p role="alert" className="text-sm text-red-700 dark:text-red-300">{settings.error.message}</p>
            <Button type="button" variant="outline" className="min-h-11" disabled={settings.isFetching} onClick={() => settings.refetch()}>Try again</Button>
          </div>
        ) : (
          <form className="space-y-4" onSubmit={(event) => {
            event.preventDefault();
            if (!save.isPending && email.trim() !== savedEmail) save.mutate(email.trim() || null);
          }}>
            <div className="space-y-2">
              <Label htmlFor="verification-email">Recipient email</Label>
              <Input id="verification-email" name="notification_email" type="email" autoComplete="email" maxLength={254}
                value={email} disabled={save.isPending} aria-describedby="verification-email-help"
                aria-invalid={save.isError || undefined} className="min-h-11"
                onChange={(event) => { setDraft(event.target.value); setSaved(false); save.reset(); }} />
              <p id="verification-email-help" className="text-sm text-muted-foreground">Leave blank to turn off new-request emails.</p>
              {save.isError && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{save.error.message}</p>}
            </div>
            {settings.data?.sender_configured === false && (
              <p className="text-sm text-muted-foreground">Delivery starts once the server&apos;s email sender is configured.</p>
            )}
            {saved && <p role="status" className="text-sm font-medium">{savedEmail ? "Recipient saved." : "Email notifications turned off."}</p>}
            <DialogFooter>
              <Button type="submit" className="min-h-11 touch-manipulation" disabled={save.isPending || email.trim() === savedEmail}>
                {save.isPending ? "Saving…" : "Save settings"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

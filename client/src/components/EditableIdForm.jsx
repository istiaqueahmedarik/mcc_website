"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useActionState, useMemo, useState } from "react";

export default function EditableIdForm({
  action,
  fieldName,
  inputId,
  current,
  placeholder,
  saveVariant = "default",
  saveLabel = "Save",
  label,
  className = "",
  inputClassName = "",
  saveClassName = "",
}) {
  const initialValue = current || "";
  const [value, setValue] = useState(initialValue);
  const [error, formAction, pending] = useActionState(action, null);

  const canSubmit = useMemo(() => {
    const changed = value.trim() !== initialValue.trim();
    return changed && value.trim().length > 0;
  }, [value, initialValue]);

  return (
    <form action={formAction} className={`${className} flex flex-wrap items-center gap-2`.trim()}>
      {label && (
        <Label htmlFor={inputId} className="text-sm">
          {label}
        </Label>
      )}
      <Input
        id={inputId}
        name={fieldName}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        aria-label={label || (fieldName === "cf_id" ? "Codeforces handle" : "VJudge username")}
        aria-describedby={error ? `${inputId}-error` : undefined}
        maxLength={64}
        disabled={pending}
        className={inputClassName || "text-xs h-8 profile-focus-ring flex-1"}
        style={{ borderRadius: "var(--profile-radius-sm)" }}
      />
      <Button
        type="submit"
        size="sm"
        variant={saveVariant}
        disabled={!canSubmit || pending}
        className={`${saveClassName || "text-xs h-8 px-3 profile-focus-ring"} ${
          !canSubmit ? "opacity-60 cursor-not-allowed" : ""
        }`.trim()}
        style={{
          borderRadius: "var(--profile-radius-sm)",
          ...(saveVariant === "default" && {
            background: "hsl(var(--profile-primary))",
            color: "white",
          }),
        }}
      >
        {pending ? "Saving…" : saveLabel}
      </Button>
      {error && <p id={`${inputId}-error`} role="alert" className="basis-full text-sm text-red-700 dark:text-red-300">{error}</p>}
    </form>
  );
}

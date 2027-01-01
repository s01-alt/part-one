"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { emailCodeAction, type CodeState } from "@/lib/auth/actions";

/** Sign in with a 6-digit code sent by email (no password, no magic link). */
export function EmailCodeForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<CodeState, FormData>(emailCodeAction, { step: "email", next });

  return (
    <form action={action} className="flex flex-col gap-3 rounded-sm bg-card p-5 shadow-sm ring-1 ring-black/5">
      <input type="hidden" name="next" value={next} />
      {state.step === "email" ? (
        <>
          <Label htmlFor="login-email">Email</Label>
          <Input id="login-email" name="email" type="email" inputMode="email" autoComplete="email" required placeholder="you@email.com" defaultValue={state.email} className="h-11" />
          <Button type="submit" name="intent" value="send" className="h-11" disabled={pending}>
            {pending && <Loader2 className="animate-spin" data-icon="inline-start" />} Email me a sign-in code
          </Button>
        </>
      ) : (
        <>
          <p className="text-sm">
            We sent a 6-digit code to <strong>{state.email}</strong>. It expires in 10 minutes.
          </p>
          <input type="hidden" name="email" value={state.email} />
          <Label htmlFor="login-code">Sign-in code</Label>
          <Input
            id="login-code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 ]{6,7}"
            maxLength={7}
            required
            autoFocus
            placeholder="123456"
            className="h-11 font-mono text-lg tracking-[0.3em]"
          />
          <Button type="submit" name="intent" value="verify" className="h-11" disabled={pending}>
            {pending && <Loader2 className="animate-spin" data-icon="inline-start" />} Sign in
          </Button>
          <div className="flex justify-between text-xs">
            <button type="submit" name="intent" value="resend" formNoValidate className="underline underline-offset-4" disabled={pending}>
              Send a new code
            </button>
            <button type="submit" name="intent" value="change" formNoValidate className="underline underline-offset-4" disabled={pending}>
              Use another email
            </button>
          </div>
        </>
      )}
      {state.error && (
        <p role="alert" className="rounded-sm border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {state.error}
        </p>
      )}
    </form>
  );
}

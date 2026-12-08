"use client";

import * as React from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { ArrowRight, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { PoweredByZavni, WaqtLogo } from "@/components/brand/brand-mark";

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  Configuration:
    "Server auth configuration is incomplete (check AUTH_SECRET, DATABASE_URL, or Google OAuth env vars in deployment settings).",
  AccessDenied: "Access was denied for this account.",
  Verification: "Verification token expired or invalid.",
  OAuthSignin: "Could not start Google sign-in.",
  OAuthCallback: "Google sign-in callback failed.",
  CredentialsSignin: "Invalid email or password.",
};

export function SignInClient({
  googleEnabled,
  initialError,
}: {
  googleEnabled: boolean;
  initialError?: string;
}) {
  const router = useRouter();
  const [mode, setMode] = React.useState<"signin" | "register">("signin");
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState(
    initialError
      ? AUTH_ERROR_MESSAGES[initialError] || `Authentication error: ${initialError}`
      : ""
  );
  const [loading, setLoading] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      if (mode === "register") {
        const res = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, email, password }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Could not create account");
          setLoading(false);
          return;
        }
      }

      const result = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });

      if (result?.error) {
        setError(
          result.error === "Configuration"
            ? AUTH_ERROR_MESSAGES.Configuration
            : "Invalid email or password"
        );
        setLoading(false);
        return;
      }

      router.push("/");
      router.refresh();
    } catch {
      setError("Authentication failed. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)] px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <WaqtLogo
            size={48}
            priority
            className="mx-auto rounded-xl shadow-xs"
          />
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            WAQT
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Make Every Moment Count — Personal Operating System
          </p>
        </div>

        <Card>
          <CardContent className="p-6 space-y-5">
            <div className="flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-1">
              <button
                type="button"
                onClick={() => setMode("signin")}
                className={`flex-1 rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  mode === "signin"
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => setMode("register")}
                className={`flex-1 rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  mode === "register"
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                Create Account
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {mode === "register" && (
                <div>
                  <Label htmlFor="name">Full Name</Label>
                  <Input
                    id="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Adi Khan"
                    required
                  />
                </div>
              )}

              <div>
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                />
              </div>

              <div>
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  minLength={6}
                  required
                />
              </div>

              {error && (
                <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
                  {error}
                </p>
              )}

              <Button type="submit" className="w-full" disabled={loading}>
                {loading
                  ? "Working..."
                  : mode === "signin"
                    ? "Enter WAQT"
                    : "Create Workspace"}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>

            <div className="border-t border-[var(--border-subtle)] pt-4 space-y-2.5">
              {googleEnabled && (
                <Button
                  type="button"
                  variant="outline"
                  className="w-full text-xs"
                  onClick={() => signIn("google", { callbackUrl: "/" })}
                >
                  Continue with Google
                </Button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMode("signin");
                  setEmail("demo@waqt.app");
                  setPassword("WaqtDemo2026!");
                }}
                className="w-full flex items-center justify-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Fill seeded demo credentials (demo@waqt.app)
              </button>
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-center pt-1">
          <PoweredByZavni />
        </div>
      </div>
    </div>
  );
}

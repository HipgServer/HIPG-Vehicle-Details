"use client";

import { useState } from "react";
import Link from "next/link";
import { Lock, Mail, ShieldCheck, Loader2, ArrowLeft, Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";

export default function AdminLoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [redirecting, setRedirecting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || redirecting) return;

    setLoading(true);
    try {
      const res = await fetch("/api/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Invalid credentials");
        setLoading(false);
        return;
      }

      setRedirecting(true);
      toast.success(`Welcome back, ${json.user.fullName}`);

      // Respect ?next= param if safe, otherwise go to /admin
      const params = new URLSearchParams(window.location.search);
      const nextParam = params.get("next");
      const target =
        nextParam && nextParam.startsWith("/admin") && nextParam !== "/admin/login"
          ? nextParam
          : "/admin";

      // Full navigation ensures the newly set HttpOnly session cookie is sent immediately
      // and avoids Next.js App Router cache bouncing back to /admin/login.
      window.location.replace(target);
    } catch {
      toast.error("Login request failed. Please try again.");
      setLoading(false);
    }
  };

  const isBusy = loading || redirecting;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-[#0b1f3a] via-[#133661] to-slate-900 p-4">
      <div className="w-full max-w-md space-y-4">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-200 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Driver QR Scanner
        </Link>

        <Card className="border-slate-200/20 shadow-2xl">
          <CardHeader className="text-center pb-2">
            <div className="mx-auto mb-2 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0b1f3a] text-white shadow-md">
              <ShieldCheck className="h-7 w-7 text-sky-300" />
            </div>
            <CardTitle className="text-2xl">Administrator Login</CardTitle>
            <p className="text-xs text-slate-500">
              FleetPro Management Console (Admins Only)
            </p>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="email">Admin Email</Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                  <Input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    disabled={isBusy}
                    placeholder="admin@fleetlog.lk"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="pl-10"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                  <Input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    disabled={isBusy}
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pl-10 pr-10"
                  />
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-3 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <Button type="submit" size="lg" className="w-full" disabled={isBusy}>
                {redirecting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Opening Dashboard...
                  </>
                ) : loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Signing in...
                  </>
                ) : (
                  "Sign In to Admin Console"
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

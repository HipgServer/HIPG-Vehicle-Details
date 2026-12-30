"use client";

import { useState } from "react";
import {
  User,
  Phone,
  Lock,
  Loader2,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  LogIn,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { DriverOption } from "./DriverSearchSelect";

export interface AuthenticatedDriver extends DriverOption {
  username?: string;
  phone?: string;
}

interface DriverAuthPanelProps {
  onAuthenticated: (driver: AuthenticatedDriver) => void;
}

export function DriverAuthPanel({ onAuthenticated }: DriverAuthPanelProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [loading, setLoading] = useState(false);
  const [showPin, setShowPin] = useState(false);

  // Login fields
  const [loginUsername, setLoginUsername] = useState("");
  const [loginPin, setLoginPin] = useState("");

  // Register fields
  const [fullName, setFullName] = useState("");
  const [regUsername, setRegUsername] = useState("");
  const [phone, setPhone] = useState("");
  const [regPin, setRegPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");

  const digitsOnly = (val: string) => val.replace(/\D/g, "").slice(0, 4);

  const pinsMatch = confirmPin.length === 4 && regPin === confirmPin;
  const pinsMismatch = confirmPin.length === 4 && regPin !== confirmPin;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loginPin.length !== 4) {
      toast.error("Please enter your 4-digit PIN.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/driver/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          username: loginUsername.trim(),
          pin: loginPin,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Login failed.");
        return;
      }

      toast.success(`Welcome, ${json.driver.fullName}!`);
      onAuthenticated(json.driver);
    } catch {
      toast.error("Network error during login. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (regPin.length !== 4) {
      toast.error("PIN must be exactly 4 digits.");
      return;
    }
    if (regPin !== confirmPin) {
      toast.error("Both PIN numbers must match.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/driver/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          fullName: fullName.trim(),
          username: regUsername.trim().toLowerCase(),
          phone: phone.trim(),
          pin: regPin,
          confirmPin,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Registration failed.");
        return;
      }

      toast.success(`Registered & logged in as ${json.driver.fullName}!`);
      onAuthenticated(json.driver);
    } catch {
      toast.error("Network error during registration. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Segmented Tabs: Login / Register */}
      <div className="grid grid-cols-2 gap-1.5 rounded-full bg-slate-200/80 p-1">
        <button
          type="button"
          onClick={() => setMode("login")}
          className={cn(
            "inline-flex items-center justify-center gap-1.5 rounded-full py-2.5 text-sm font-bold transition-all cursor-pointer",
            mode === "login"
              ? "bg-[#1565d8] text-white shadow-sm"
              : "text-slate-600 hover:text-[#0b1f3a]"
          )}
        >
          <LogIn className="h-4 w-4" />
          Login
        </button>
        <button
          type="button"
          onClick={() => setMode("register")}
          className={cn(
            "inline-flex items-center justify-center gap-1.5 rounded-full py-2.5 text-sm font-bold transition-all cursor-pointer",
            mode === "register"
              ? "bg-[#1565d8] text-white shadow-sm"
              : "text-slate-600 hover:text-[#0b1f3a]"
          )}
        >
          <UserPlus className="h-4 w-4" />
          Register
        </button>
      </div>

      <div className="rounded-3xl bg-white p-5 border border-slate-200/80 shadow-sm">
        {mode === "login" ? (
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="text-center space-y-1">
              <h2 className="text-lg font-extrabold text-[#0b1f3a]">Driver Login</h2>
              <p className="text-xs text-slate-500">
                Enter your username and 4-digit PIN
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="driver-login-user">Username / Mobile No</Label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <Input
                  id="driver-login-user"
                  required
                  autoComplete="username"
                  placeholder="e.g. kasun or 0771234567"
                  value={loginUsername}
                  onChange={(e) => setLoginUsername(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="driver-login-pin">4-Digit PIN</Label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <Input
                  id="driver-login-pin"
                  type={showPin ? "text" : "password"}
                  inputMode="numeric"
                  pattern="\d{4}"
                  maxLength={4}
                  required
                  autoComplete="current-password"
                  placeholder="••••"
                  value={loginPin}
                  onChange={(e) => setLoginPin(digitsOnly(e.target.value))}
                  className="pl-10 pr-10 font-mono text-lg tracking-[0.4em]"
                />
                <button
                  type="button"
                  onClick={() => setShowPin((p) => !p)}
                  aria-label={showPin ? "Hide PIN" : "Show PIN"}
                  className="absolute right-3 top-3 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <Button type="submit" size="lg" className="w-full h-13" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Logging in...
                </>
              ) : (
                "Login & Continue"
              )}
            </Button>

            <p className="text-center text-xs text-slate-500">
              New driver?{" "}
              <button
                type="button"
                onClick={() => setMode("register")}
                className="font-bold text-[#1565d8] hover:underline cursor-pointer"
              >
                Register here
              </button>
            </p>
          </form>
        ) : (
          <form onSubmit={handleRegister} className="space-y-3.5">
            <div className="text-center space-y-1">
              <h2 className="text-lg font-extrabold text-[#0b1f3a]">Driver Register</h2>
              <p className="text-xs text-slate-500">
                Create your username & 4-digit PIN once on this phone
              </p>
            </div>

            <div className="space-y-1">
              <Label htmlFor="reg-fullname">Full Name *</Label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <Input
                  id="reg-fullname"
                  required
                  placeholder="e.g. Kasun Perera"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="reg-username">Username *</Label>
              <Input
                id="reg-username"
                required
                autoCapitalize="none"
                placeholder="e.g. kasun123"
                value={regUsername}
                onChange={(e) => setRegUsername(e.target.value.replace(/\s+/g, "").toLowerCase())}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="reg-phone">Mobile Number *</Label>
              <div className="relative">
                <Phone className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <Input
                  id="reg-phone"
                  type="tel"
                  inputMode="tel"
                  required
                  placeholder="e.g. 0771234567"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="reg-pin">4-Digit PIN *</Label>
                <Input
                  id="reg-pin"
                  type={showPin ? "text" : "password"}
                  inputMode="numeric"
                  pattern="\d{4}"
                  maxLength={4}
                  required
                  placeholder="••••"
                  value={regPin}
                  onChange={(e) => setRegPin(digitsOnly(e.target.value))}
                  className="font-mono text-center text-lg tracking-[0.2em] sm:tracking-[0.35em]"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="reg-confirm-pin">Confirm PIN *</Label>
                <Input
                  id="reg-confirm-pin"
                  type={showPin ? "text" : "password"}
                  inputMode="numeric"
                  pattern="\d{4}"
                  maxLength={4}
                  required
                  placeholder="••••"
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(digitsOnly(e.target.value))}
                  className={cn(
                    "font-mono text-center text-lg tracking-[0.2em] sm:tracking-[0.35em]",
                    pinsMatch && "border-emerald-500 focus:border-emerald-500",
                    pinsMismatch && "border-red-500 focus:border-red-500"
                  )}
                />
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => setShowPin((p) => !p)}
                className="inline-flex items-center gap-1 font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                {showPin ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                {showPin ? "Hide PIN" : "Show PIN"}
              </button>

              {pinsMatch && (
                <span className="inline-flex items-center gap-1 font-bold text-emerald-600">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  PIN matches
                </span>
              )}
              {pinsMismatch && (
                <span className="inline-flex items-center gap-1 font-bold text-red-600">
                  <AlertCircle className="h-3.5 w-3.5" />
                  PINs do not match
                </span>
              )}
            </div>

            <Button
              type="submit"
              size="lg"
              className="w-full h-13"
              disabled={loading || pinsMismatch}
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Registering...
                </>
              ) : (
                "Register & Login"
              )}
            </Button>
          </form>
        )}
      </div>

      <p className="text-center text-[11px] font-medium text-slate-500">
        Your login stays saved on this phone until you tap <strong>Logout</strong>.
      </p>
    </div>
  );
}


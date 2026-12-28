"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import {
  AuthMessage,
  AuthShell,
  authInputClass,
  authSubmitClass,
} from "@/components/auth/AuthShell";
import { getErrorMessage } from "@/components/auth/errors";
import { getPostLoginPath } from "@/components/auth/redirect";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const supabase = createClient();

  // Auth Method: 'otp' | 'password'
  const [authMethod, setAuthMethod] = useState<"otp" | "password">("otp");

  // Form Fields
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Flow & State Handlers
  const [otpSent, setOtpSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  // 60-second cooldown timer for Resend OTP
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const ensureAnonymousProfile = async (userId: string) => {
    try {
      const { data: existing } = await supabase
        .from("profiles")
        .select("id")
        .eq("id", userId)
        .maybeSingle();

      if (!existing) {
        const randomNum = Math.floor(1000 + Math.random() * 9000);
        await supabase.from("profiles").insert({
          id: userId,
          username: `Anon_${randomNum}`,
        });
      }
    } catch {
      // Non-blocking fallback
    }
  };

  // 1. Send OTP Code
  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!email.trim() || resendCooldown > 0) return;

    setLoading(true);
    setError(null);
    setNotice(null);

    try {
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: {
          shouldCreateUser: false, // Login only; registration happens on /signup
        },
      });

      if (otpError) throw otpError;

      setOtpSent(true);
      setResendCooldown(60);
      setNotice(`Verification code sent to ${email.trim()}. Check your inbox.`);
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Failed to send verification code. Please try again."));
    } finally {
      setLoading(false);
    }
  };

  // 2. Verify OTP Code
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otpCode.trim().length < 6) return;

    setLoading(true);
    setError(null);

    try {
      const { data, error: verifyError } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token: otpCode.trim(),
        type: "email",
      });

      if (verifyError) throw verifyError;

      if (data?.user) {
        await ensureAnonymousProfile(data.user.id);
        router.refresh();
        router.push(getPostLoginPath());
      }
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Invalid or expired verification code."));
    } finally {
      setLoading(false);
    }
  };

  // 3. Password Login
  const handlePasswordAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;

    setLoading(true);
    setError(null);

    try {
      const { data, error: signInErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInErr) throw signInErr;

      if (data?.session) {
        router.refresh();
        router.push(getPostLoginPath());
      }
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Invalid email or password."));
    } finally {
      setLoading(false);
    }
  };

  const switchMethod = (method: "otp" | "password") => {
    setAuthMethod(method);
    setError(null);
    setNotice(null);
  };

  const emailField = (
    <div className="space-y-1.5">
      <label htmlFor="login-email" className="text-xs font-bold">
        Email Address
      </label>
      <input
        id="login-email"
        type="email"
        autoComplete="email"
        placeholder="you@example.com"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
        className={authInputClass}
      />
    </div>
  );

  const messages = (
    <>
      {notice && <AuthMessage tone="success">{notice}</AuthMessage>}
      {error && <AuthMessage tone="error">{error}</AuthMessage>}
    </>
  );

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in with a one-time email code or your password."
      footer={
        <>
          New to Humynity?{" "}
          <Link
            href="/signup"
            className="font-bold text-[#0A0A0A] underline decoration-[#00AEEF] decoration-2 underline-offset-4"
          >
            Create an account
          </Link>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-1 p-1 rounded-pill border-[1.5px] border-[#0A0A0A]">
        {(
          [
            { id: "otp", label: "Email code" },
            { id: "password", label: "Password" },
          ] as const
        ).map((method) => (
          <button
            key={method.id}
            type="button"
            aria-pressed={authMethod === method.id}
            onClick={() => switchMethod(method.id)}
            className={`h-9 rounded-pill text-xs font-bold cursor-pointer ${
              authMethod === method.id
                ? "bg-[#FFF200] text-[#0A0A0A]"
                : "text-[#0A0A0A]/65 hover:text-[#0A0A0A]"
            }`}
          >
            {method.label}
          </button>
        ))}
      </div>

      {/* OTP step 1: request a code */}
      {authMethod === "otp" && !otpSent && (
        <form onSubmit={handleSendOtp} className="space-y-4">
          {emailField}
          {messages}
          <button type="submit" disabled={loading || !email.trim()} className={authSubmitClass}>
            {loading ? "Sending code..." : "Send code"}
          </button>
        </form>
      )}

      {/* OTP step 2: verify the code */}
      {authMethod === "otp" && otpSent && (
        <form onSubmit={handleVerifyOtp} className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex justify-between items-center">
              <label htmlFor="login-otp" className="text-xs font-bold">
                6-digit code
              </label>
              <button
                type="button"
                onClick={() => {
                  setOtpSent(false);
                  setOtpCode("");
                  setError(null);
                  setNotice(null);
                }}
                className="text-[11px] font-semibold underline cursor-pointer"
              >
                Change email
              </button>
            </div>
            <input
              id="login-otp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="000000"
              maxLength={6}
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value)}
              required
              autoFocus
              className="w-full h-12 text-center font-mono text-xl tracking-widest rounded-[13px] border-[1.5px] border-[#0A0A0A] bg-white placeholder:text-[#0A0A0A]/30 focus:border-[#00AEEF]"
            />
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="text-[#0A0A0A]/65">Didn&apos;t get the code?</span>
            <button
              type="button"
              disabled={resendCooldown > 0 || loading}
              onClick={() => handleSendOtp()}
              className="font-bold underline disabled:opacity-50 disabled:no-underline cursor-pointer"
            >
              {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend code"}
            </button>
          </div>

          {messages}
          <button
            type="submit"
            disabled={loading || otpCode.trim().length < 6}
            className={authSubmitClass}
          >
            {loading ? "Verifying..." : "Verify & sign in"}
          </button>
        </form>
      )}

      {/* Password */}
      {authMethod === "password" && (
        <form onSubmit={handlePasswordAuth} className="space-y-4">
          {emailField}
          <div className="space-y-1.5">
            <div className="flex justify-between items-center">
              <label htmlFor="login-password" className="text-xs font-bold">
                Password
              </label>
              <button
                type="button"
                onClick={() => {
                  switchMethod("otp");
                  setNotice("Sign in with an email code instead. No password needed.");
                }}
                className="text-[11px] font-semibold underline cursor-pointer"
              >
                Forgot password?
              </button>
            </div>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className={`${authInputClass} pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label="Toggle password visibility"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#0A0A0A]/60 hover:text-[#0A0A0A] cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
          {messages}
          <button
            type="submit"
            disabled={loading || !email.trim() || !password}
            className={authSubmitClass}
          >
            {loading ? "Signing in..." : "Sign in"}
          </button>
        </form>
      )}
    </AuthShell>
  );
}

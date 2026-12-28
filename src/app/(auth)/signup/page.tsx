"use client";

import { useState } from "react";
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
import { createClient } from "@/lib/supabase/client";

const COUNTRY_CODES = ["+91", "+1", "+44", "+61", "+971", "+65"];

export default function SignUpPage() {
  const router = useRouter();
  const supabase = createClient();

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [username, setUsername] = useState("");

  const [countryCode, setCountryCode] = useState("+91");
  const [whatsapp, setWhatsapp] = useState("");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const handle = username.trim();
    if (!/^[a-zA-Z0-9._]{3,24}$/.test(handle)) {
      setError("Username must be 3–24 letters, numbers, underscores, or dots, with no spaces.");
      return;
    }
    if (handle.toLowerCase() === `${firstName}${lastName}`.replace(/\s+/g, "").toLowerCase()) {
      setError("Your username is public, so it can't be your real name. Please pick another.");
      return;
    }
    if (countryCode === "+91" && whatsapp.length !== 10) {
      setError("Please enter a valid 10-digit mobile number.");
      return;
    }

    setLoading(true);

    try {
      // 1. Verify username availability
      const { data: isAvailable, error: checkError } = await supabase.rpc(
        "check_username_available",
        { target_username: username.trim() }
      );

      if (checkError) throw checkError;

      if (!isAvailable) {
        setError("This public username is already taken. Please pick another.");
        setLoading(false);
        return;
      }

      // 2. Format WhatsApp contact
      const fullWhatsapp = `${countryCode}${whatsapp.trim()}`;

      // 3. Register user with secure metadata
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            first_name: firstName.trim(),
            last_name: lastName.trim(),
            username: username.trim(),
            whatsapp: fullWhatsapp,
          },
        },
      });

      if (signUpError) throw signUpError;

      if (data.user) {
        setSuccess(true);
        // With a session already issued, AppLayout forwards the user into the app.
        if (!data.session) {
          setTimeout(() => {
            router.push("/login");
          }, 2200);
        }
      }
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Failed to create account. Please try again."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Join Humynity"
      subtitle="Your name and contact details stay private. Other members only see your username."
      footer={
        <>
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-bold text-[#0A0A0A] underline decoration-[#00AEEF] decoration-2 underline-offset-4"
          >
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSignUp} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="signup-first" className="text-xs font-bold">
              First Name
            </label>
            <input
              id="signup-first"
              type="text"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              required
              autoComplete="given-name"
              className={authInputClass}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="signup-last" className="text-xs font-bold">
              Last Name
            </label>
            <input
              id="signup-last"
              type="text"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              required
              autoComplete="family-name"
              className={authInputClass}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="signup-username" className="text-xs font-bold">
            Username
          </label>
          <input
            id="signup-username"
            type="text"
            autoComplete="username"
            placeholder="e.g. pixel_maker_07"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            className={`${authInputClass} font-mono`}
          />
          <p className="text-[11px] text-[#0A0A0A]/65">This is public, so don&apos;t use your real name.</p>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="signup-whatsapp" className="text-xs font-bold">
            WhatsApp Number
          </label>
          <div className="flex gap-2">
            <select
              aria-label="Country code"
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value)}
              className="h-11 px-2.5 w-24 shrink-0 rounded-[13px] border-[1.5px] border-[#0A0A0A] bg-white text-sm font-mono focus:border-[#00AEEF]"
            >
              {COUNTRY_CODES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
            <input
              id="signup-whatsapp"
              type="tel"
              autoComplete="tel-national"
              placeholder="9876543210"
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value.replace(/\D/g, ""))}
              required
              className={`${authInputClass} font-mono`}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="signup-email" className="text-xs font-bold">
            Email Address
          </label>
          <input
            id="signup-email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className={authInputClass}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="signup-password" className="text-xs font-bold">
            Password
          </label>
          <div className="relative">
            <input
              id="signup-password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="At least 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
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

        <label className="flex items-start gap-2.5 text-xs text-[#0A0A0A]/75 cursor-pointer">
          <input
            type="checkbox"
            checked={agreeTerms}
            onChange={(e) => setAgreeTerms(e.target.checked)}
            required
            className="w-4 h-4 mt-0.5 accent-[#00AEEF]"
          />
          <span>
            I agree to the{" "}
            <Link href="/terms" target="_blank" className="font-bold text-[#0A0A0A] underline">
              Terms &amp; Conditions
            </Link>
          </span>
        </label>

        {error && <AuthMessage tone="error">{error}</AuthMessage>}

        {success ? (
          <AuthMessage tone="success">
            Account created. If we emailed you a confirmation link, open it before signing in.
          </AuthMessage>
        ) : (
          <button type="submit" disabled={loading} className={authSubmitClass}>
            {loading ? "Creating account..." : "Create account"}
          </button>
        )}
      </form>
    </AuthShell>
  );
}

"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { ErrorCard, LoadingCard } from "@/components/profile/WorkerState";
import { createClient } from "@/lib/supabase/client";

const PREFERENCES = [
  {
    key: "email_match_alerts",
    label: "Email Match Alerts",
    description: "Get an email when a new task or expert match is ready.",
  },
  {
    key: "radar_sound",
    label: "Live Radar Sound",
    description: "Play a chime when a task lands on your radar.",
  },
  {
    key: "whatsapp_digest",
    label: "WhatsApp Status Updates",
    description: "Get escrow release and payout updates on WhatsApp.",
  },
] as const;

type Preferences = Record<(typeof PREFERENCES)[number]["key"], boolean>;

const DEFAULT_PREFERENCES: Preferences = {
  email_match_alerts: true,
  radar_sound: true,
  whatsapp_digest: false,
};

export default function SettingsPage() {
  const { logout } = useAuth();
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [preferences, setPreferences] = useState<Preferences | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    let isMounted = true;
    supabase.auth.getUser().then(({ data, error }) => {
      if (!isMounted) return;
      if (error) {
        setLoadFailed(true);
        return;
      }
      setPreferences({
        ...DEFAULT_PREFERENCES,
        ...data.user.user_metadata?.notification_preferences,
      });
    });
    return () => {
      isMounted = false;
    };
  }, [supabase]);

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    const { error } = await supabase.auth.updateUser({
      data: { notification_preferences: preferences },
    });
    setSaving(false);
    setMessage(
      error
        ? { tone: "error", text: error.message || "We couldn't save your preferences." }
        : { tone: "ok", text: "Preferences saved." }
    );
  };

  const handleSignOut = async () => {
    await logout();
    router.refresh();
    router.push("/login");
  };

  return (
    <div className="space-y-6">
      {loadFailed && (
        <ErrorCard message="We couldn't load your preferences. Please refresh the page." />
      )}
      {!loadFailed && !preferences && <LoadingCard label="Loading preferences..." />}
      {preferences && (
        <div className="p-6 sm:p-8 rounded-panel bg-white border-[1.5px] border-[#0A0A0A] space-y-2">
          <div className="pb-3 border-b border-[#0A0A0A]/15">
            <h2 className="font-serif text-2xl font-bold">Notifications</h2>
            <p className="text-xs text-[#0A0A0A]/65 mt-0.5">
              Your choices are saved now and will apply when these alerts launch.
            </p>
          </div>

          <div className="divide-y divide-[#0A0A0A]/10">
            {PREFERENCES.map(({ key, label, description }) => {
              const checked = preferences[key];
              return (
                <div key={key} className="py-4 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold">{label}</p>
                    <p className="text-xs text-[#0A0A0A]/65 mt-0.5">{description}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={checked}
                    aria-label={label}
                    onClick={() => {
                      setPreferences({ ...preferences, [key]: !checked });
                      setMessage(null);
                    }}
                    className={`relative w-12 h-7 rounded-pill border-[1.5px] border-[#0A0A0A] shrink-0 cursor-pointer ${
                      checked ? "bg-[#00AEEF]" : "bg-[#0A0A0A]/10"
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 w-5 h-5 rounded-full bg-white border border-[#0A0A0A] ${
                        checked ? "left-[22px]" : "left-0.5"
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="pt-4 flex items-center justify-end gap-4">
            {message && (
              <p
                role={message.tone === "error" ? "alert" : "status"}
                className={`text-xs font-bold ${message.tone === "error" ? "text-[#EC008C]" : ""}`}
              >
                {message.text}
              </p>
            )}
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="btn-tactile h-10 px-6 rounded-pill border-[1.5px] border-[#0A0A0A] bg-[#FFF200] text-xs font-bold shadow-[0_2px_0_#0A0A0A] disabled:opacity-60 cursor-pointer"
            >
              {saving ? "Saving..." : "Save Preferences"}
            </button>
          </div>
        </div>
      )}

      <div className="p-6 rounded-panel bg-white border-[1.5px] border-[#0A0A0A] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-lg font-bold">Session</h2>
          <p className="text-xs text-[#0A0A0A]/70">Sign out of Humynity on this device.</p>
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          className="btn-tactile inline-flex items-center justify-center gap-2 h-10 px-5 rounded-pill border-[1.5px] border-[#EC008C] bg-[#EC008C]/10 text-xs font-bold text-[#EC008C] cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </div>
    </div>
  );
}

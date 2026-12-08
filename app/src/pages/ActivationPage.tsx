import React, { useEffect, useState } from "react";
import {
  activateLifetimeLicense,
  checkActivationStatus,
  TRIAL_DAYS,
  type ActivationStatus,
} from "../utils/deviceActivation";
import {
  DEFAULT_BRANDING,
  getActiveBrandingSync,
  type CustomBrandingSettings,
} from "../utils/brandingTheme";

interface ActivationPageProps {
  onActivated: (status: ActivationStatus) => void;
  onContinueTrial?: () => void;
}

export function ActivationPage({ onActivated, onContinueTrial }: ActivationPageProps) {
  const [status, setStatus] = useState<ActivationStatus | null>(null);
  const [keyInput, setKeyInput] = useState("");
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [branding] = useState<CustomBrandingSettings>(() => getActiveBrandingSync());
  const [logoFailed, setLogoFailed] = useState(false);

  useEffect(() => {
    checkActivationStatus().then(setStatus);
  }, []);

  const activeLogoSrc = branding.businessLogoUrl || "/jkr-pos-logo.png";
  const displayAlt = (branding.businessName || DEFAULT_BRANDING.businessName).trim();

  async function handleCopyDeviceId() {
    if (!status?.deviceId) return;
    try {
      await navigator.clipboard.writeText(status.deviceId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setMessage("");
    setIsError(false);

    const res = await activateLifetimeLicense(keyInput);
    setSubmitting(false);

    if (!res.ok || !res.status) {
      setIsError(true);
      setMessage(res.message);
      return;
    }

    setIsError(false);
    setMessage(res.message);
    onActivated(res.status);
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#f1f5f9",
        padding: "20px",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "430px",
          backgroundColor: "#ffffff",
          border: "1px solid #e2e8f0",
          borderRadius: "12px",
          padding: "28px 24px",
          boxShadow: "0 12px 28px rgba(15, 23, 42, 0.1)",
          display: "flex",
          flexDirection: "column",
          gap: "16px",
        }}
      >
        <div style={{ textAlign: "center" }}>
          {!logoFailed ? (
            <img
              src={activeLogoSrc}
              alt={displayAlt}
              onError={() => setLogoFailed(true)}
              style={{
                maxWidth: "220px",
                maxHeight: "74px",
                width: "auto",
                height: "auto",
                objectFit: "contain",
                display: "inline-block",
                marginBottom: "8px",
              }}
            />
          ) : null}
          <h2 style={{ margin: 0, fontSize: "19px", fontWeight: 800, color: 'var(--jkr-theme-color, #0284c7)' }}>
            {status?.isTrialActive ? `${TRIAL_DAYS}-Day Trial & Lifetime Activation` : "System Activation Required"}
          </h2>
          <p style={{ margin: "6px 0 0", fontSize: "12px", color: "#64748b", lineHeight: 1.45 }}>
            {status?.isTrialActive
              ? `Naka-30-Day Free Trial pa ang device na ito (${status.trialDaysLeft} ${status.trialDaysLeft === 1 ? "day" : "days"} left, hanggang ${status.trialEndsAt}). Pwede mo nang i-activate ang Lifetime License anumang oras.`
              : "Tapos na ang 30-day trial period. Ipadala ang iyong Device ID upang makakuha ng Lifetime Activation Code."}
          </p>
        </div>

        <div
          style={{
            backgroundColor: "#f8fafc",
            border: "1px solid #cbd5e1",
            borderRadius: "8px",
            padding: "12px",
          }}
        >
          <div style={{ fontSize: "11px", fontWeight: 700, color: "#475569", marginBottom: "6px" }}>
            YOUR DEVICE ID
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
            <code
              style={{
                fontSize: "14px",
                fontWeight: 800,
                color: "#0f172a",
                letterSpacing: "0.06em",
                userSelect: "all",
              }}
            >
              {status?.deviceId || "Loading..."}
            </code>
            <button
              type="button"
              onClick={handleCopyDeviceId}
              style={{
                padding: "6px 10px",
                borderRadius: "6px",
                border: "1px solid #cbd5e1",
                backgroundColor: "#ffffff",
                color: "#0f172a",
                fontSize: "12px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {copied ? "Copied!" : "Copy ID"}
            </button>
          </div>
        </div>

        {message && (
          <div
            style={{
              backgroundColor: isError ? "#fef2f2" : "#f0fdf4",
              border: `1px solid ${isError ? "#fecaca" : "#bbf7d0"}`,
              color: isError ? "#dc2626" : "#15803d",
              fontSize: "12px",
              padding: "9px 12px",
              borderRadius: "6px",
              textAlign: "center",
              fontWeight: 600,
            }}
          >
            {message}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <div>
            <label
              style={{
                display: "block",
                fontSize: "12px",
                fontWeight: 600,
                color: "#475569",
                marginBottom: "4px",
              }}
            >
              Lifetime Activation Code
            </label>
            <input
              type="text"
              value={keyInput}
              onChange={(e) => {
                setKeyInput(e.target.value.toUpperCase());
                setMessage("");
              }}
              placeholder="XXXX-XXXX-XXXX-XXXX"
              style={{
                width: "100%",
                padding: '9px 10px',
                borderRadius: "6px",
                border: "1px solid #cbd5e1",
                fontSize: "14px",
                fontWeight: 700,
                letterSpacing: "0.08em",
                boxSizing: "border-box",
              }}
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            style={{
              backgroundColor: "var(--jkr-primary, #1d4ed8)",
              color: "#ffffff",
              border: "none",
              borderRadius: "6px",
              padding: "11px",
              fontSize: "14px",
              fontWeight: 700,
              cursor: submitting ? "not-allowed" : "pointer",
            }}
          >
            {submitting ? "Verifying..." : "Activate Lifetime License"}
          </button>
        </form>

        {status?.isTrialActive && onContinueTrial && (
          <button
            type="button"
            onClick={onContinueTrial}
            style={{
              backgroundColor: "transparent",
              color: "#334155",
              border: "1px solid #cbd5e1",
              borderRadius: "6px",
              padding: "9px",
              fontSize: "13px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Continue with {status.trialDaysLeft}-Day Trial
          </button>
        )}
      </div>
    </div>
  );
}

export default ActivationPage;

import React, { useEffect, useState } from "react";
import {
  DEFAULT_BRANDING,
  getActiveBrandingSync,
  loadCustomBranding,
  type CustomBrandingSettings,
} from "../utils/brandingTheme";

export interface AuthSession {
  username: string;
  role: "owner" | "cashier";
  loggedInAt: string;
}

interface LoginPageProps {
  onLoginSuccess: (session: AuthSession) => void;
}

const CREDENTIALS_KEY = "JKR_POS_v4_credentials";

export function getStoredCredentials() {
  try {
    const raw = localStorage.getItem(CREDENTIALS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.ownerUser && parsed?.ownerPass) return parsed;
    }
  } catch {
    // fallback to defaults
  }
  return {
    ownerUser: "owner",
    ownerPass: "1234",
    cashierUser: "cashier",
    cashierPass: "0000",
  };
}

export function LoginPage({ onLoginSuccess }: LoginPageProps) {
  const [username, setUsername] = useState("owner");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [branding, setBranding] = useState<CustomBrandingSettings>(() => getActiveBrandingSync());
  const [logoFailed, setLogoFailed] = useState(false);

  useEffect(() => {
    let active = true;
    loadCustomBranding().then((loaded) => {
      if (active) {
        setBranding(loaded);
        setLogoFailed(false);
        document.title = loaded.businessName || DEFAULT_BRANDING.businessName;
      }
    });

    const handleBrandingUpdate = (ev: Event) => {
      const customEv = ev as CustomEvent<CustomBrandingSettings>;
      if (customEv.detail) {
        setBranding(customEv.detail);
        setLogoFailed(false);
        document.title = customEv.detail.businessName || DEFAULT_BRANDING.businessName;
      } else {
        loadCustomBranding().then((loaded) => {
          if (active) {
            setBranding(loaded);
            setLogoFailed(false);
            document.title = loaded.businessName || DEFAULT_BRANDING.businessName;
          }
        });
      }
    };

    window.addEventListener("jkr-branding-updated", handleBrandingUpdate);
    return () => {
      active = false;
      window.removeEventListener("jkr-branding-updated", handleBrandingUpdate);
    };
  }, []);

  const activeLogoSrc = branding.businessLogoUrl || "/jkr-pos-logo.png";
  const displayAlt = (branding.businessName || DEFAULT_BRANDING.businessName).trim();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const creds = getStoredCredentials();
    const u = username.trim().toLowerCase();

    if (u === creds.ownerUser.toLowerCase() && password === creds.ownerPass) {
      onLoginSuccess({
        username: creds.ownerUser,
        role: "owner",
        loggedInAt: new Date().toISOString(),
      });
      return;
    }

    if (u === creds.cashierUser.toLowerCase() && password === creds.cashierPass) {
      onLoginSuccess({
        username: creds.cashierUser,
        role: "cashier",
        loggedInAt: new Date().toISOString(),
      });
      return;
    }

    setError("Mali ang username o password/PIN.");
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
      <form
        onSubmit={handleSubmit}
        style={{
          width: "100%",
          maxWidth: "390px",
          backgroundColor: "#ffffff",
          border: "1px solid #e2e8f0",
          borderRadius: "12px",
          padding: "28px 24px",
          boxShadow: "0 10px 25px rgba(15, 23, 42, 0.08)",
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
                maxWidth: "240px",
                maxHeight: "86px",
                width: "auto",
                height: "auto",
                objectFit: "contain",
                display: "inline-block",
                marginBottom: "6px",
              }}
            />
          ) : (
            <div
              style={{
                width: "52px",
                height: "52px",
                borderRadius: "12px",
                backgroundColor: "var(--jkr-primary, #1d4ed8)",
                color: "#ffffff",
                fontWeight: 800,
                fontSize: "18px",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                marginBottom: "8px",
              }}
            >
              JKR
            </div>
          )}
          <p style={{ margin: "2px 0 0", fontSize: "12px", color: "#64748b" }}>
            Sign in para buksan ang POS Management System
          </p>
        </div>

        {error && (
          <div
            style={{
              backgroundColor: "#fef2f2",
              border: "1px solid #fecaca",
              color: "#dc2626",
              fontSize: "13px",
              padding: "8px 12px",
              borderRadius: "6px",
              textAlign: "center",
            }}
          >
            {error}
          </div>
        )}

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
            Username
          </label>
          <input
            type="text"
            value={username}
            onChange={(e) => {
              setUsername(e.target.value);
              setError("");
            }}
            placeholder="owner or cashier"
            style={{
              width: "100%",
              padding: '9px 10px',
              borderRadius: "6px",
              border: "1px solid #cbd5e1",
              fontSize: "14px",
              boxSizing: "border-box",
            }}
          />
        </div>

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
            Password / PIN
          </label>
          <input
            type="password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setError("");
            }}
            placeholder="Ilagay ang PIN / Password"
            autoFocus
            style={{
              width: "100%",
              padding: '9px 10px',
              borderRadius: "6px",
              border: "1px solid #cbd5e1",
              fontSize: "14px",
              boxSizing: "border-box",
            }}
          />
        </div>

        <button
          type="submit"
          style={{
            backgroundColor: "var(--jkr-primary, #1d4ed8)",
            color: "#ffffff",
            border: "none",
            borderRadius: "6px",
            padding: "11px",
            fontSize: "14px",
            fontWeight: 700,
            cursor: "pointer",
            marginTop: "4px",
          }}
        >
          Sign In
        </button>

        <div style={{ fontSize: "11px", color: "#94a3b8", textAlign: "center" }}>
          Default Owner: <strong>owner</strong> / PIN: <strong>1234</strong>
        </div>
      </form>
    </div>
  );
}

export default LoginPage;

"use client";

import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { loginAction, type LoginState } from "@/lib/auth-actions";

const initial: LoginState = { error: null };

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.18 1.48-4.97 2.31-8.16 2.31-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
      <path fill="none" d="M0 0h48v48H0z"/>
    </svg>
  );
}

export function LoginForm() {
  const [state, formAction, isPending] = useActionState(loginAction, initial);
  const params = useSearchParams();
  const googleError = params.get("error");

  return (
    <div>
      {/* Google Sign-in button */}
      <a
        href="/api/auth/google"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 10,
          width: "100%",
          padding: "10px 16px",
          border: "1px solid #dedad5",
          borderRadius: 999,
          background: "#fff",
          fontFamily: "inherit",
          fontSize: 14,
          fontWeight: 500,
          color: "#2d2b2b",
          textDecoration: "none",
          boxSizing: "border-box",
          marginBottom: 16,
          transition: "background 150ms, border-color 150ms",
        }}
      >
        <GoogleIcon />
        Sign in with Google
      </a>

      {/* Divider */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
        <div style={{ flex: 1, height: 1, background: "#ebe8e4" }} />
        <span style={{ fontSize: 12, color: "#b8b4af" }}>หรือ</span>
        <div style={{ flex: 1, height: 1, background: "#ebe8e4" }} />
      </div>

      {/* Google error */}
      {googleError && (
        <div
          style={{
            background: "rgba(239,68,68,.08)",
            color: "#dc2626",
            borderRadius: 12,
            padding: "10px 12px",
            fontSize: 13,
            marginBottom: 14,
            textAlign: "left",
          }}
        >
          {googleError}
        </div>
      )}

    <form action={formAction}>
      {state.error && (
        <div
          style={{
            background: "rgba(239,68,68,.08)",
            color: "#dc2626",
            borderRadius: 12,
            padding: "10px 12px",
            fontSize: 13,
            marginBottom: 14,
            textAlign: "left",
          }}
        >
          {state.error}
        </div>
      )}

      <div style={{ marginBottom: 12, textAlign: "left" }}>
        <label
          htmlFor="email"
          style={{ display: "block", fontSize: 12.5, color: "#9e9b97", marginBottom: 5 }}
        >
          อีเมล
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="chakrit@foretoday.asia"
          style={{
            width: "100%",
            fontFamily: "inherit",
            fontSize: 14,
            color: "#2d2b2b",
            background: "#fafaf9",
            border: "1px solid #dedad5",
            borderRadius: 12,
            padding: "10px 14px",
            boxSizing: "border-box",
            outline: "none",
            transition: "border-color 160ms, box-shadow 160ms",
          }}
        />
      </div>

      <div style={{ marginBottom: 20, textAlign: "left" }}>
        <label
          htmlFor="password"
          style={{ display: "block", fontSize: 12.5, color: "#9e9b97", marginBottom: 5 }}
        >
          รหัสผ่าน
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          placeholder="••••••••"
          style={{
            width: "100%",
            fontFamily: "inherit",
            fontSize: 14,
            color: "#2d2b2b",
            background: "#fafaf9",
            border: "1px solid #dedad5",
            borderRadius: 12,
            padding: "10px 14px",
            boxSizing: "border-box",
            outline: "none",
            transition: "border-color 160ms, box-shadow 160ms",
          }}
        />
      </div>

      <button
        type="submit"
        disabled={isPending}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          border: "none",
          borderRadius: 999,
          padding: "11px 16px",
          fontFamily: "inherit",
          fontWeight: 500,
          fontSize: 15,
          color: "#fff",
          cursor: isPending ? "wait" : "pointer",
          opacity: isPending ? 0.7 : 1,
          background: "linear-gradient(135deg, #ff582d, #fe6d00)",
          boxShadow: "0 16px 40px rgba(255,88,45,.25)",
          transition: "transform 120ms, box-shadow 180ms, opacity 160ms",
        }}
      >
        {isPending ? "กำลังเข้าสู่ระบบ…" : "เข้าสู่ระบบ →"}
      </button>
    </form>
    </div>
  );
}

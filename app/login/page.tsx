import { Suspense } from "react";
import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <>
      {/* Login page */}
      <div
        style={{
          minHeight: "100vh",
          width: "100%",
          display: "grid",
          placeItems: "center",
          padding: "24px 16px",
          background:
            "radial-gradient(1200px 600px at 80% -10%, rgba(255,171,36,.18), transparent 60%), radial-gradient(900px 500px at -10% 110%, rgba(255,88,45,.12), transparent 60%), #f7f7f7",
          position: "relative",
          zIndex: 1,
        }}
      >
        {/* Card */}
        <div
          style={{
            background: "#fff",
            border: "1px solid #ebe8e4",
            borderRadius: 24,
            padding: "36px 32px 28px",
            width: "min(400px, 100%)",
            boxShadow: "0 24px 64px rgba(45,43,43,.10), 0 2px 8px rgba(45,43,43,.06)",
            textAlign: "center",
          }}
        >
          {/* Logo */}
          <div style={{ display: "flex", justifyContent: "center", marginBottom: 16 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/symbol.png" alt="ForeToday" width={56} height={56} style={{ display: "block" }} />
          </div>

          {/* Brand label */}
          <p
            style={{
              fontSize: 11,
              letterSpacing: "0.12em",
              textTransform: "uppercase",
              color: "#fe6d00",
              margin: "0 0 4px",
              fontWeight: 500,
            }}
          >
            Core Performance
          </p>

          {/* Headline */}
          <h1
            style={{
              fontSize: 22,
              fontWeight: 500,
              margin: "0 0 4px",
              letterSpacing: "-0.01em",
              color: "#2d2b2b",
            }}
          >
            Better Performance,
          </h1>
          <h1
            style={{
              fontSize: 22,
              fontWeight: 500,
              margin: "0 0 20px",
              letterSpacing: "-0.01em",
              background: "linear-gradient(90deg, #ff582d, #fe6d00 60%, #ffab24)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              backgroundClip: "text",
            }}
          >
            Start Today
          </h1>

          <Suspense fallback={null}>
            <LoginForm />
          </Suspense>

          {/* Footer note */}
          <p style={{ fontSize: 12.5, color: "#9e9b97", margin: "16px 0 0" }}>
            ใช้ได้เฉพาะอีเมล @foretoday.asia
          </p>
        </div>
      </div>

    </>
  );
}

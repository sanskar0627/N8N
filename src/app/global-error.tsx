"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

export default function GlobalError({
  error,
}: {
  error: Error & { digest?: string };
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          background: "#eeeff2",
          color: "#20252d",
          fontFamily: "system-ui, sans-serif",
          textAlign: "center",
        }}
      >
        <title>Something went wrong | M9M</title>
        <main style={{ padding: 24 }}>
          <h1 style={{ fontSize: 20, margin: "0 0 4px" }}>
            Something went wrong
          </h1>
          <p style={{ fontSize: 14, margin: "0 0 16px", color: "#5b616b" }}>
            M9M ran into a problem. Reloading the page usually fixes it.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              padding: "8px 16px",
              border: 0,
              borderRadius: 6,
              background: "#d03e0e",
              color: "#fff",
              font: "500 14px system-ui, sans-serif",
              cursor: "pointer",
            }}
          >
            Reload
          </button>
        </main>
      </body>
    </html>
  );
}

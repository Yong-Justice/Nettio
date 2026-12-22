"use client";

import { createAuthClient } from "better-auth/react";
import { twoFactorClient } from "better-auth/client/plugins";

const apiBase = process.env.NEXT_PUBLIC_NETTIO_API_URL;

export const authClient = createAuthClient({
  baseURL: apiBase,
  fetchOptions: {
    credentials: "include"
  },
  plugins: [
    twoFactorClient({
      onTwoFactorRedirect() {
        if (typeof window !== "undefined") {
          window.location.assign("/verify-two-factor");
        }
      }
    })
  ]
});

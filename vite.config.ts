import react from "@vitejs/plugin-react";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";
import { localPlays } from "./scripts/local-plays.mjs";

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  if (command === "build" && !(env.VITE_BACKEND === "firebase" && env.VITE_FIREBASE_PROJECT_ID && env.VITE_FIREBASE_API_KEY)) {
    throw new Error("A production build needs the Firebase settings in .env.production. See README.md.");
  }
  return {
    plugins: [react(), localPlays()],
    test: { include: ["tests/**/*.test.ts"], exclude: process.env.FIRESTORE_EMULATOR_HOST ? [] : ["tests/rules.test.ts"] },
  };
});

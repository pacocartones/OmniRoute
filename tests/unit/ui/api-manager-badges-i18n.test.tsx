import { cleanup, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, it, vi } from "vitest";
import ApiManagerPageClient from "@/app/(dashboard)/dashboard/api-manager/ApiManagerPageClient";
import en from "@/i18n/messages/en.json";

// The real next-intl, so the page reads the catalog of the provider below.
vi.mock("next-intl", async (importOriginal) => await importOriginal());

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

// A stand-in for a translated catalog: every apiManager text is wrapped in « ».
const translated = {
  ...en,
  apiManager: Object.fromEntries(
    Object.entries(en.apiManager).map(([key, value]) => [
      key,
      typeof value === "string" ? `«${value}»` : value,
    ])
  ),
};

function key(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    name: id,
    key: "sk-test-masked",
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

async function renderRow(messages: typeof en, overrides: Record<string, unknown>) {
  const routes: Record<string, unknown> = {
    "/api/keys": { keys: [key("limited-key", overrides)] },
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => Response.json(routes[url] ?? {}))
  );
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <ApiManagerPageClient />
    </NextIntlClientProvider>
  );
  const row = (await screen.findByText("limited-key")).closest("tr");
  expect(row).not.toBeNull();
  return row!;
}

const restricted = {
  allowedConnections: ["connection-1"],
  allowedCombos: ["combo-1", "combo-2"],
  noLog: true,
  autoResolve: true,
  usageLimitEnabled: true,
  maxSessions: 3,
  scopes: ["manage", "policy:bypass-provider-quota"],
  isBanned: true,
  expiresAt: "2026-01-02T00:00:00.000Z",
};

const badges = [
  "1 connection",
  "2 combos",
  "No-Log",
  "Auto-Resolve",
  "USD quota",
  "Bypass provider quota cutoffs",
  "Sessions: 0/3",
  "Manage",
  "Banned",
  "Expired",
];

it("takes every API key badge and the costs link from the message catalog", async () => {
  const row = await renderRow(translated as typeof en, restricted);

  const missing = badges.filter((badge) => !row.textContent?.includes(`«${badge}»`));
  expect(missing).toEqual([]);
  expect(within(row).getByRole("link", { name: "«View costs for limited-key»" })).toBeTruthy();
});

it("counts restricted connections and combos with the plural of the language", async () => {
  const row = await renderRow(en, {
    allowedConnections: ["connection-1", "connection-2"],
    allowedCombos: ["combo-1"],
  });

  expect(row.textContent).toContain("2 connections");
  expect(row.textContent).toMatch(/1 combo(?!s)/);
});

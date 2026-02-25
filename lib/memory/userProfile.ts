/**
 * Simple file-based user profile store for travel preferences.
 * Used by the agent to remember preferred airports, cabin class, budget, etc.
 */

import { readFile, writeFile, mkdir } from "fs/promises";
import path from "path";

export interface UserProfile {
  name?: string;
  preferredAirports?: string[];
  preferredCabin?: "economy" | "premium_economy" | "business" | "first";
  budgetRange?: { min?: number; max?: number; currency?: string };
  travelStyle?: string;
  homeAirport?: string;
  lastUpdated?: string;
}

const DEFAULT_PROFILE: UserProfile = {};

const DATA_DIR = path.join(process.cwd(), "data");
const PROFILES_FILE = path.join(DATA_DIR, "user-profiles.json");

async function ensureDataDir(): Promise<void> {
  try {
    await mkdir(DATA_DIR, { recursive: true });
  } catch {
    // ignore if exists
  }
}

async function loadProfiles(): Promise<Record<string, UserProfile>> {
  await ensureDataDir();
  try {
    const raw = await readFile(PROFILES_FILE, "utf-8");
    const data = JSON.parse(raw) as Record<string, UserProfile>;
    return typeof data === "object" && data !== null ? data : {};
  } catch {
    return {};
  }
}

async function saveProfiles(profiles: Record<string, UserProfile>): Promise<void> {
  await ensureDataDir();
  await writeFile(PROFILES_FILE, JSON.stringify(profiles, null, 2), "utf-8");
}

/**
 * Get stored profile for a user. Returns empty profile if none exists.
 */
export async function getUserProfile(userId: string): Promise<UserProfile> {
  const profiles = await loadProfiles();
  return profiles[userId] ?? { ...DEFAULT_PROFILE };
}

/**
 * Update profile with partial changes. Merges into existing profile.
 */
export async function updateUserProfile(
  userId: string,
  changes: Partial<UserProfile>
): Promise<UserProfile> {
  const profiles = await loadProfiles();
  const current = profiles[userId] ?? {};
  const updated: UserProfile = {
    ...current,
    ...changes,
    lastUpdated: new Date().toISOString()
  };
  profiles[userId] = updated;
  await saveProfiles(profiles);
  return updated;
}

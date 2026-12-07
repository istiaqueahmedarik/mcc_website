"use server";

import { cookies } from "next/headers";

const serverBase = (
  process.env.SERVER_URL ||
  process.env.NEXT_PUBLIC_SERVER_URL ||
  ""
).replace(/\/+$/, "");

async function optionalAuthHeaders() {
  const token = (await cookies()).get("token")?.value;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function parseJsonSafe(response) {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

export async function getActiveSeatPlanSummaries() {
  if (!serverBase) {
    return { success: false, summaries: {}, error: "Server URL is not configured." };
  }
  try {
    const headers = await optionalAuthHeaders();
    const response = await fetch(`${serverBase}/seat-plans/active-summary`, {
      method: "GET",
      headers,
      cache: "no-store",
    });
    const data = await parseJsonSafe(response);
    if (!response.ok) {
      return {
        success: false,
        summaries: {},
        error: data.error || "Could not load seat plan summaries.",
      };
    }
    return {
      success: true,
      summaries: data?.summaries && typeof data.summaries === "object" ? data.summaries : {},
    };
  } catch (error) {
    console.error("getActiveSeatPlanSummaries error:", error);
    return { success: false, summaries: {}, error: "Could not reach seat plan service." };
  }
}

export async function getContestSeatPlan(contestId) {
  if (!serverBase) {
    return { success: false, error: "Server URL is not configured." };
  }
  if (!contestId && contestId !== 0) {
    return { success: false, error: "Contest ID is required." };
  }
  try {
    const headers = await optionalAuthHeaders();
    const response = await fetch(
      `${serverBase}/seat-plans/contest/${encodeURIComponent(String(contestId))}`,
      {
        method: "GET",
        headers,
        cache: "no-store",
      },
    );
    const data = await parseJsonSafe(response);
    if (response.status === 404) {
      return {
        success: false,
        notFound: true,
        error: data.error || "No seat plan has been published for this contest.",
      };
    }
    if (!response.ok) {
      return {
        success: false,
        error: data.error || "Could not load seat plan.",
      };
    }
    return {
      success: true,
      seat_plan: data.seat_plan || null,
      templates: Array.isArray(data.templates) ? data.templates : [],
      assignments: Array.isArray(data.assignments) ? data.assignments : [],
      my_seats: Array.isArray(data.my_seats) ? data.my_seats : [],
    };
  } catch (error) {
    console.error("getContestSeatPlan error:", error);
    return { success: false, error: "Could not reach seat plan service." };
  }
}

export async function getSeatPlanTemplates() {
  if (!serverBase) {
    return { success: false, templates: [], error: "Server URL is not configured." };
  }
  try {
    const response = await fetch(`${serverBase}/seat-plans/templates`, {
      method: "GET",
      cache: "no-store",
    });
    const data = await parseJsonSafe(response);
    if (!response.ok) {
      return {
        success: false,
        templates: [],
        error: data.error || "Could not load lab templates.",
      };
    }
    return {
      success: true,
      templates: Array.isArray(data.templates) ? data.templates : [],
    };
  } catch (error) {
    console.error("getSeatPlanTemplates error:", error);
    return { success: false, templates: [], error: "Could not reach seat plan service." };
  }
}

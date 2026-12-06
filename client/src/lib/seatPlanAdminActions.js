"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

const serverBase = (
  process.env.SERVER_URL ||
  process.env.NEXT_PUBLIC_SERVER_URL ||
  ""
).replace(/\/+$/, "");

async function getAuthToken() {
  return (await cookies()).get("token")?.value || "";
}

async function parseJsonSafe(response) {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

export async function getSeatPlanTemplatesAction() {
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
        error: data.error || "Failed to load lab templates.",
      };
    }
    return {
      success: true,
      templates: Array.isArray(data.templates) ? data.templates : [],
    };
  } catch (error) {
    console.error("getSeatPlanTemplatesAction error:", error);
    return { success: false, templates: [], error: "Could not reach seat plan service." };
  }
}

export async function getContestSeatPlanDetailAction(contestId) {
  if (!serverBase) {
    return { success: false, error: "Server URL is not configured." };
  }
  if (!contestId && contestId !== 0) {
    return { success: false, error: "Contest ID is required." };
  }
  try {
    const token = await getAuthToken();
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;

    const response = await fetch(
      `${serverBase}/seat-plans/contest/${encodeURIComponent(String(contestId))}`,
      { method: "GET", headers, cache: "no-store" },
    );
    if (response.status === 404) {
      return { success: true, has_seat_plan: false, seat_plan: null, templates: [], assignments: [] };
    }
    const data = await parseJsonSafe(response);
    if (!response.ok) {
      return {
        success: false,
        error: data.error || "Failed to load contest seat plan.",
      };
    }
    return {
      success: true,
      has_seat_plan: Boolean(data.seat_plan),
      seat_plan: data.seat_plan || null,
      templates: Array.isArray(data.templates) ? data.templates : [],
      assignments: Array.isArray(data.assignments) ? data.assignments : [],
    };
  } catch (error) {
    console.error("getContestSeatPlanDetailAction error:", error);
    return { success: false, error: "Could not load contest seat plan." };
  }
}

export async function getAdminContestSeatPlanSummariesAction(contestIds = []) {
  if (!serverBase) {
    return { success: false, summaries: {}, error: "Server URL is not configured." };
  }
  const summaries = {};
  try {
    const token = await getAuthToken();
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;

    // 1. Batch fetch active contests in one query
    const activeRes = await fetch(`${serverBase}/seat-plans/active-summary`, {
      method: "GET",
      headers,
      cache: "no-store",
    });
    if (activeRes.ok) {
      const activeData = await parseJsonSafe(activeRes);
      if (activeData?.summaries && typeof activeData.summaries === "object") {
        Object.assign(summaries, activeData.summaries);
      }
    }

    // 2. Check non-active / ended contests in bounded parallel chunks so admin badges stay accurate
    const remainingIds = (Array.isArray(contestIds) ? contestIds : [])
      .map((id) => String(id))
      .filter((id) => id && !(id in summaries))
      .slice(0, 30);

    const CHUNK_SIZE = 6;
    for (let i = 0; i < remainingIds.length; i += CHUNK_SIZE) {
      const chunk = remainingIds.slice(i, i + CHUNK_SIZE);
      const results = await Promise.all(
        chunk.map(async (id) => {
          try {
            const res = await fetch(
              `${serverBase}/seat-plans/contest/${encodeURIComponent(id)}`,
              { method: "GET", headers, cache: "no-store" },
            );
            if (res.status === 404) {
              return [id, { contest_id: id, has_seat_plan: false, mode: null, labs: [] }];
            }
            if (!res.ok) return null;
            const data = await parseJsonSafe(res);
            if (!data?.seat_plan) {
              return [id, { contest_id: id, has_seat_plan: false, mode: null, labs: [] }];
            }
            return [
              id,
              {
                contest_id: data.seat_plan.contest_id,
                has_seat_plan: true,
                mode: data.seat_plan.mode,
                labs: data.seat_plan.labs || [],
                team_collection_id: data.seat_plan.team_collection_id || null,
                updated_at: data.seat_plan.updated_at || null,
              },
            ];
          } catch {
            return null;
          }
        }),
      );
      for (const entry of results) {
        if (entry) summaries[entry[0]] = entry[1];
      }
    }

    return { success: true, summaries };
  } catch (error) {
    console.error("getAdminContestSeatPlanSummariesAction error:", error);
    return { success: false, summaries, error: "Could not load seat plan summaries." };
  }
}

export async function getAdminTeamCollectionsAction() {
  if (!serverBase) {
    return { success: false, collections: [], error: "Server URL is not configured." };
  }
  const token = await getAuthToken();
  if (!token) {
    return { success: false, collections: [], error: "Unauthorized. Please sign in again." };
  }
  try {
    const response = await fetch(`${serverBase}/team-collection/admin/list`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
    });
    const data = await parseJsonSafe(response);
    if (!response.ok) {
      return {
        success: false,
        collections: [],
        error: data.error || "Failed to load team collections.",
      };
    }
    return {
      success: true,
      collections: Array.isArray(data.result) ? data.result : [],
    };
  } catch (error) {
    console.error("getAdminTeamCollectionsAction error:", error);
    return { success: false, collections: [], error: "Could not load team collections." };
  }
}

export async function previewSeatPlanAction(formData) {
  if (!serverBase) {
    return { success: false, valid: false, errors: [], error: "Server URL is not configured." };
  }
  const token = await getAuthToken();
  if (!token) {
    return {
      success: false,
      valid: false,
      errors: [],
      error: "Unauthorized. Please sign in as an administrator.",
    };
  }
  try {
    const response = await fetch(`${serverBase}/seat-plans/admin/preview`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: formData,
      cache: "no-store",
    });
    const data = await parseJsonSafe(response);
    if (!response.ok) {
      return {
        success: false,
        valid: false,
        summary: data.summary || null,
        assignments: [],
        errors: Array.isArray(data.errors) ? data.errors : [],
        error:
          data.error ||
          (response.status === 401
            ? "Admin authorization required."
            : "Preview request failed."),
      };
    }
    return {
      success: true,
      valid: Boolean(data.valid),
      summary: data.summary || null,
      assignments: Array.isArray(data.assignments) ? data.assignments : [],
      errors: Array.isArray(data.errors) ? data.errors : [],
    };
  } catch (error) {
    console.error("previewSeatPlanAction error:", error);
    return {
      success: false,
      valid: false,
      errors: [],
      error: "Could not reach the seat plan preview service.",
    };
  }
}

export async function saveSeatPlanAction(formData) {
  if (!serverBase) {
    return { success: false, error: "Server URL is not configured." };
  }
  const token = await getAuthToken();
  if (!token) {
    return {
      success: false,
      error: "Unauthorized. Please sign in as an administrator.",
    };
  }
  try {
    const response = await fetch(`${serverBase}/seat-plans/admin/save`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: formData,
      cache: "no-store",
    });
    const data = await parseJsonSafe(response);
    if (!response.ok) {
      return {
        success: false,
        valid: false,
        summary: data.summary || null,
        errors: Array.isArray(data.errors) ? data.errors : [],
        error:
          data.error ||
          (response.status === 401
            ? "Admin authorization required."
            : response.status === 400
              ? "Please fix the validation errors before publishing."
              : "Failed to publish seat plan."),
      };
    }
    revalidatePath("/admin/custom-contests");
    revalidatePath("/contest_reminders");
    return {
      success: true,
      seat_plan: data.seat_plan || null,
      summary: data.summary || null,
      assignments: Array.isArray(data.assignments) ? data.assignments : [],
    };
  } catch (error) {
    console.error("saveSeatPlanAction error:", error);
    return {
      success: false,
      error: "Could not reach the seat plan save service.",
    };
  }
}

export async function deleteSeatPlanAction(contestId) {
  if (!serverBase) {
    return { success: false, error: "Server URL is not configured." };
  }
  const token = await getAuthToken();
  if (!token) {
    return {
      success: false,
      error: "Unauthorized. Please sign in as an administrator.",
    };
  }
  try {
    const response = await fetch(
      `${serverBase}/seat-plans/admin/${encodeURIComponent(String(contestId))}`,
      {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
      },
    );
    const data = await parseJsonSafe(response);
    if (!response.ok) {
      return {
        success: false,
        error:
          data.error ||
          (response.status === 401
            ? "Admin authorization required."
            : "Failed to remove seat plan."),
      };
    }
    revalidatePath("/admin/custom-contests");
    revalidatePath("/contest_reminders");
    return {
      success: true,
      deleted: true,
      contest_id: contestId,
    };
  } catch (error) {
    console.error("deleteSeatPlanAction error:", error);
    return {
      success: false,
      error: "Could not reach the seat plan delete service.",
    };
  }
}

'use server';

import { revalidatePath } from 'next/cache';
import { getBapsContests, getBapsStandings } from '@/lib/data-sources/baps';
import { getTophContests, getTophStandings } from '@/lib/data-sources/toph';
import { fetchProgsityStandings, ProgsityError } from '@/lib/data-sources/progsity';
import { providerName } from '@/lib/data-sources/providers';
import { UnifiedContest, UnifiedStandingsResponse, ContestProvider, processCustomRanks } from '@/lib/data-sources/unified';

const API = (process.env.SERVER_URL || process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:5000').replace(/\/+$/, '');

export async function getAllContests(): Promise<UnifiedContest[]> {
  try {
    // 1. Check if the contests list is saved in DB
    let isListSaved = false;
    const resStatus = await fetch(`${API}/saved-standings/list-status`, { cache: 'no-store' });
    if (resStatus.ok) {
      const statusData = await resStatus.json();
      isListSaved = statusData.success && statusData.saved;
    }

    // 2. If list is saved, ONLY load from the database
    if (isListSaved) {
      const resDb = await fetch(`${API}/saved-standings/all`, { cache: 'no-store' });
      if (resDb.ok) {
        const dbData = await resDb.json();
        if (dbData.success && dbData.contests) {
          const savedContests = dbData.contests.map((c: any) => ({
            id: c.slug,
            slug: c.slug,
            title: c.title,
            provider: c.provider,
            startsAt: c.startsAt,
            durationMinutes: c.durationMinutes,
            published: c.published,
            isSaved: c.isSaved,
          }));
          savedContests.sort((a: any, b: any) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime());
          return savedContests;
        }
      }
    }
  } catch (err) {
    console.error('Failed to check database for cached contests', err);
  }

  // 3. Fallback: Fetch live contests from crawlers
  let liveContests: UnifiedContest[] = [];
  try {
    const [bapsContests, tophContests] = await Promise.all([
      getBapsContests(),
      getTophContests()
    ]);
    liveContests = [...bapsContests, ...tophContests];
  } catch (error) {
    console.error('Failed to fetch live contests', error);
  }

  // 4. Fetch whatever saved contests are in the database (e.g. manually added ones)
  let savedContests: UnifiedContest[] = [];
  try {
    const resDb = await fetch(`${API}/saved-standings/all`, { cache: 'no-store' });
    if (resDb.ok) {
      const dbData = await resDb.json();
      if (dbData.success && dbData.contests) {
        savedContests = dbData.contests.map((c: any) => ({
          id: c.slug,
          slug: c.slug,
          title: c.title,
          provider: c.provider,
          startsAt: c.startsAt,
          durationMinutes: c.durationMinutes,
          published: c.published,
          isSaved: c.isSaved,
        }));
      }
    }
  } catch (err) {
    console.error('Failed to fetch saved contests from DB', err);
  }

  // 5. Merge live and saved contests
  const contestsMap = new Map<string, UnifiedContest>();
  
  liveContests.forEach(c => {
    const key = `${c.provider}-${c.slug}`;
    contestsMap.set(key, { ...c, published: false, isSaved: false });
  });
  
  savedContests.forEach(c => {
    const key = `${c.provider}-${c.slug}`;
    contestsMap.set(key, c);
  });

  const all = Array.from(contestsMap.values());
  all.sort((a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime());
  return all;
}

function filterAndReprocessStandings(standings: any[] | undefined, blacklist: Set<string>) {
  if (!standings || blacklist.size === 0) return standings || [];
  
  // 1. Flatten all rows (main + skipped)
  const flattened: any[] = [];
  standings.forEach(row => {
    const { skippedTeams, ...mainTeam } = row;
    flattened.push(mainTeam);
    if (skippedTeams && Array.isArray(skippedTeams)) {
      flattened.push(...skippedTeams);
    }
  });
  
  // 2. Filter blacklisted
  const filtered = flattened.filter(t => !blacklist.has(t.teamName.toLowerCase().trim()));
  
  // 3. Sort by score desc, penalty asc, then originalRank asc
  filtered.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.penalty !== b.penalty) return a.penalty - b.penalty;
    return (a.originalRank || 0) - (b.originalRank || 0);
  });
  
  // 4. Reprocess custom ranks
  return processCustomRanks(filtered);
}

type StandingsResult = { data: UnifiedStandingsResponse | null; error?: string };

async function loadBlacklist(): Promise<Set<string>> {
  const blacklistSet = new Set<string>();
  try {
    const blacklistRes = await fetch(`${API}/saved-standings/blacklist`, { cache: 'no-store' });
    if (blacklistRes.ok) {
      const blData = await blacklistRes.json();
      if (blData.success && blData.blacklist) {
        blData.blacklist.forEach((b: string) => blacklistSet.add(b.toLowerCase().trim()));
      }
    }
  } catch (err) {
    console.error('Failed to load blacklist', err);
  }
  return blacklistSet;
}

/** Fetch a provider's live board, then apply university aliases and the team blacklist. */
async function loadLiveStandings(provider: ContestProvider, slug: string, blacklistSet: Set<string>): Promise<StandingsResult> {
  const unavailable = `${providerName(provider)} standings could not be loaded.`;
  let liveData: UnifiedStandingsResponse | null = null;
  try {
    if (provider === 'baps') {
      liveData = await getBapsStandings(slug);
    } else if (provider === 'toph') {
      liveData = await getTophStandings(slug);
    } else if (provider === 'progsity') {
      liveData = await fetchProgsityStandings(slug);
    } else {
      return { data: null, error: 'Unknown contest platform.' };
    }
  } catch (error) {
    if (error instanceof ProgsityError) return { data: null, error: error.message };
    console.error(`Failed to load live standings for ${provider} ${slug}`, error);
    return { data: null, error: unavailable };
  }
  if (!liveData) return { data: null, error: unavailable };

  // Fetch and apply university aliases to live data
  try {
    const aliasesList = await getUniversityAliases();
    if (aliasesList && aliasesList.length > 0) {
      const aliasMap = new Map<string, string>();
      aliasesList.forEach(a => {
        aliasMap.set(a.aliasName.trim().toLowerCase(), a.canonicalName);
      });

      const mapRow = (row: any) => {
        if (row.institution) {
          const key = row.institution.trim().toLowerCase();
          if (aliasMap.has(key)) {
            row.institution = aliasMap.get(key)!;
          }
        }
        if (row.skippedTeams && Array.isArray(row.skippedTeams)) {
          row.skippedTeams.forEach(mapRow);
        }
      };

      if (liveData.standings) {
        liveData.standings.forEach(mapRow);
      }
    }
  } catch (e) {
    console.error('Failed to apply aliases to live standings data', e);
  }

  const finalStandings = filterAndReprocessStandings(liveData.standings, blacklistSet);

  return {
    data: {
      ...liveData,
      standings: finalStandings,
      isSaved: false
    }
  };
}

export async function getContestStandings(provider: ContestProvider, slug: string): Promise<UnifiedStandingsResponse | null> {
  return (await getContestStandingsResult(provider, slug)).data;
}

/** Like getContestStandings, but also explains why live standings could not be loaded. */
export async function getContestStandingsResult(provider: ContestProvider, slug: string): Promise<StandingsResult> {
  try {
    const blacklistSet = await loadBlacklist();

    // 1. Try to fetch from backend DB first
    try {
      const resDb = await fetch(`${API}/saved-standings?provider=${provider}&slug=${slug}`, { cache: 'no-store' });
      if (resDb.ok) {
        const dbData = await resDb.json();
        if (dbData.success && dbData.saved) {
          const finalStandings = filterAndReprocessStandings(dbData.data?.standings, blacklistSet);
          return {
            data: {
              ...dbData.data,
              standings: finalStandings,
              isSaved: true,
              savedAt: dbData.savedAt
            }
          };
        }
      }
    } catch (err) {
      console.error('Failed to query saved standings from DB', err);
    }

    // 2. Fall back to live crawler if not saved
    return await loadLiveStandings(provider, slug, blacklistSet);
  } catch (error) {
    console.error(`Failed to get standings for ${provider} ${slug}`, error);
    return { data: null, error: 'Standings could not be loaded.' };
  }
}

/**
 * Replace a saved snapshot with fresh live standings. The saved copy is only replaced after a
 * complete, non-empty live board loads; any failure leaves it untouched.
 */
export async function refreshSavedStandings(provider: ContestProvider, slug: string): Promise<{ success: boolean; message: string }> {
  try {
    const live = await loadLiveStandings(provider, slug, await loadBlacklist());
    if (!live.data) {
      return { success: false, message: `${live.error} The saved copy was kept.` };
    }
    if (!live.data.standings || live.data.standings.length === 0) {
      return { success: false, message: `${providerName(provider)} returned no teams. The saved copy was kept.` };
    }
    const saved = await saveContestStandings(provider, slug, live.data);
    return saved.success
      ? { success: true, message: 'The saved copy now matches the latest live standings.' }
      : { success: false, message: `${saved.message}. The saved copy was kept.` };
  } catch (error) {
    console.error(`Failed to refresh standings for ${provider} ${slug}`, error);
    return { success: false, message: 'Live standings could not be loaded. The saved copy was kept.' };
  }
}

export async function saveContestStandings(provider: ContestProvider, slug: string, data: any): Promise<{ success: boolean; message: string }> {
  try {
    const { isSaved, savedAt, ...cleanData } = data;
    
    const res = await fetch(`${API}/saved-standings/save`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        provider,
        slug,
        data: cleanData
      })
    });
    
    if (res.ok) {
      const result = await res.json();
      if (result.success) {
        revalidatePath(`/admin/contests/${provider}/${slug}`);
        revalidatePath('/admin/contests');
        revalidatePath('/contests');
        return { success: true, message: 'Standings saved successfully' };
      }
    }
    return { success: false, message: 'Failed to save standings' };
  } catch (error: any) {
    console.error('Failed to save standings', error);
    return { success: false, message: error.message || 'An error occurred' };
  }
}

export async function deleteSavedStandings(provider: ContestProvider, slug: string): Promise<{ success: boolean; message: string }> {
  try {
    const res = await fetch(`${API}/saved-standings/delete`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ provider, slug })
    });
    
    if (res.ok) {
      const result = await res.json();
      if (result.success) {
        revalidatePath(`/admin/contests/${provider}/${slug}`);
        revalidatePath('/admin/contests');
        revalidatePath('/contests');
        return { success: true, message: 'Saved standings deleted successfully' };
      }
    }
    return { success: false, message: 'Failed to delete saved standings' };
  } catch (error: any) {
    console.error('Failed to delete saved standings', error);
    return { success: false, message: error.message || 'An error occurred' };
  }
}

export async function getContestsListStatus(): Promise<{ saved: boolean; savedAt: string | null }> {
  try {
    const res = await fetch(`${API}/saved-standings/list-status`, { cache: 'no-store' });
    if (res.ok) {
      const result = await res.json();
      if (result.success) {
        return { saved: result.saved, savedAt: result.savedAt };
      }
    }
    return { saved: false, savedAt: null };
  } catch (error) {
    console.error('Failed to get contests list status', error);
    return { saved: false, savedAt: null };
  }
}

export async function saveContestsList(contests: UnifiedContest[]): Promise<{ success: boolean; message: string }> {
  try {
    const res = await fetch(`${API}/saved-standings/save-list`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ contests })
    });

    if (res.ok) {
      const result = await res.json();
      if (result.success) {
        revalidatePath('/admin/contests');
        revalidatePath('/contests');
        return { success: true, message: 'Contests list saved successfully' };
      }
    }
    return { success: false, message: 'Failed to save contests list' };
  } catch (error: any) {
    console.error('Failed to save contests list', error);
    return { success: false, message: error.message || 'An error occurred' };
  }
}

export async function deleteContestsList(): Promise<{ success: boolean; message: string }> {
  try {
    const res = await fetch(`${API}/saved-standings/delete-list`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      }
    });

    if (res.ok) {
      const result = await res.json();
      if (result.success) {
        revalidatePath('/admin/contests');
        revalidatePath('/contests');
        return { success: true, message: 'Contests list unsaved successfully' };
      }
    }
    return { success: false, message: 'Failed to unsave contests list' };
  } catch (error: any) {
    console.error('Failed to unsave contests list', error);
    return { success: false, message: error.message || 'An error occurred' };
  }
}

export async function getCombinedUniversityStandings(): Promise<{ success: boolean; contests: any[]; universities: any[] }> {
  try {
    const res = await fetch(`${API}/saved-standings/combined-universities`, { cache: 'no-store' });
    if (res.ok) {
      const result = await res.json();
      if (result.success) {
        return { success: true, contests: result.contests, universities: result.universities };
      }
    }
    return { success: false, contests: [], universities: [] };
  } catch (error) {
    console.error('Failed to get combined university standings', error);
    return { success: false, contests: [], universities: [] };
  }
}

export async function getUniversityAliases(): Promise<{ aliasName: string; canonicalName: string }[]> {
  try {
    const res = await fetch(`${API}/saved-standings/aliases`, { cache: 'no-store' });
    if (res.ok) {
      const result = await res.json();
      if (result.success) {
        return result.aliases;
      }
    }
    return [];
  } catch (error) {
    console.error('Failed to get university aliases', error);
    return [];
  }
}

export async function getRawUniversities(): Promise<string[]> {
  try {
    const res = await fetch(`${API}/saved-standings/raw-universities`, { cache: 'no-store' });
    if (res.ok) {
      const result = await res.json();
      if (result.success) {
        return result.rawUniversities;
      }
    }
    return [];
  } catch (error) {
    console.error('Failed to get raw universities', error);
    return [];
  }
}

export async function mergeUniversities(aliasName: string, canonicalName: string): Promise<{ success: boolean; message: string }> {
  try {
    const res = await fetch(`${API}/saved-standings/aliases/merge`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ aliasName, canonicalName })
    });

    const result = await res.json().catch(() => ({}));
    if (res.ok) {
      if (result.success) {
        revalidatePath('/contests');
        revalidatePath('/contests/combined');
        revalidatePath('/admin/contests');
        revalidatePath('/admin/contests/combined');
        return { success: true, message: result.message };
      }
      return { success: false, message: result.error || 'Failed to merge universities' };
    }
    return { success: false, message: result.error || `Failed to merge (HTTP ${res.status})` };
  } catch (error: any) {
    console.error('Failed to merge universities', error);
    return { success: false, message: error.message || 'An error occurred' };
  }
}

export async function splitUniversityAlias(aliasName: string): Promise<{ success: boolean; message: string }> {
  try {
    const res = await fetch(`${API}/saved-standings/aliases/split`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ aliasName })
    });

    const result = await res.json().catch(() => ({}));
    if (res.ok) {
      if (result.success) {
        revalidatePath('/contests');
        revalidatePath('/contests/combined');
        revalidatePath('/admin/contests');
        revalidatePath('/admin/contests/combined');
        return { success: true, message: result.message };
      }
      return { success: false, message: result.error || 'Failed to split university alias' };
    }
    return { success: false, message: result.error || `Failed to split (HTTP ${res.status})` };
  } catch (error: any) {
    console.error('Failed to split university alias', error);
    return { success: false, message: error.message || 'An error occurred' };
  }
}

export async function getTeamBlacklist(): Promise<string[]> {
  try {
    const res = await fetch(`${API}/saved-standings/blacklist`, { cache: 'no-store' });
    if (res.ok) {
      const result = await res.json();
      if (result.success && result.blacklist) {
        return result.blacklist;
      }
    }
    return [];
  } catch (error) {
    console.error('Failed to get team blacklist', error);
    return [];
  }
}

export async function addTeamToBlacklist(teamName: string): Promise<{ success: boolean; message: string }> {
  try {
    const res = await fetch(`${API}/saved-standings/blacklist/add`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ teamName })
    });
    const result = await res.json().catch(() => ({}));
    if (res.ok && result.success) {
      revalidatePath('/contests');
      revalidatePath('/admin/contests');
      return { success: true, message: result.message };
    }
    return { success: false, message: result.error || 'Failed to blacklist team' };
  } catch (error: any) {
    console.error('Failed to add team to blacklist', error);
    return { success: false, message: error.message || 'An error occurred' };
  }
}

export async function removeTeamFromBlacklist(teamName: string): Promise<{ success: boolean; message: string }> {
  try {
    const res = await fetch(`${API}/saved-standings/blacklist/remove`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ teamName })
    });
    const result = await res.json().catch(() => ({}));
    if (res.ok && result.success) {
      revalidatePath('/contests');
      revalidatePath('/admin/contests');
      return { success: true, message: result.message };
    }
    return { success: false, message: result.error || 'Failed to remove team from blacklist' };
  } catch (error: any) {
    console.error('Failed to remove team from blacklist', error);
    return { success: false, message: error.message || 'An error occurred' };
  }
}


export async function getRawTeams(): Promise<string[]> {
  try {
    const res = await fetch(`${API}/saved-standings/raw-teams`, { cache: 'no-store' });
    if (res.ok) {
      const result = await res.json();
      if (result.success && result.rawTeams) {
        return result.rawTeams;
      }
    }
    return [];
  } catch (error) {
    console.error('Failed to get raw teams', error);
    return [];
  }
}

export async function toggleContestPublish(provider: string, slug: string): Promise<{ success: boolean; published?: boolean; message?: string }> {
  try {
    const res = await fetch(`${API}/saved-standings/toggle-publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider, slug })
    });

    const result = await res.json().catch(() => ({}));
    if (res.ok && result.success) {
      revalidatePath('/contests');
      revalidatePath('/admin/contests');
      revalidatePath('/contests/combined');
      revalidatePath('/admin/contests/combined');
      return { success: true, published: result.published };
    }
    return { success: false, message: result.error || 'Failed to toggle publish' };
  } catch (error: any) {
    console.error('Failed to toggle contest publish', error);
    return { success: false, message: error.message || 'An error occurred' };
  }
}

export async function getPublishedContests(): Promise<UnifiedContest[]> {
  try {
    const res = await fetch(`${API}/saved-standings/published`, { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      if (data.success && data.contests) {
        return data.contests.map((c: any) => ({
          id: c.slug,
          slug: c.slug,
          title: c.title,
          provider: c.provider,
          startsAt: c.startsAt,
          durationMinutes: c.durationMinutes
        }));
      }
    }
    return [];
  } catch (error: any) {
    console.error('Failed to get published contests', error);
    return [];
  }
}

export async function updateContestRegistrationFee(
  provider: string,
  slug: string,
  registrationFee: number
): Promise<{ success: boolean; message: string }> {
  try {
    const res = await fetch(`${API}/saved-standings/update-registration-fee`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ provider, slug, registrationFee }),
    });

    if (res.ok) {
      const data = await res.json();
      if (data.success) {
        revalidatePath(`/admin/contests/${provider}/${slug}`);
        revalidatePath(`/contests/${provider}/${slug}`);
        return { success: true, message: 'Registration fee updated successfully' };
      }
      return { success: false, message: data.error || 'Failed to update registration fee' };
    }
    return { success: false, message: 'Failed to connect to server' };
  } catch (err: any) {
    console.error('Error updating registration fee', err);
    return { success: false, message: err.message || 'An error occurred' };
  }
}

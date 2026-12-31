export type ContestProvider = 'baps' | 'toph' | 'progsity';

export interface UnifiedContest {
  id: string | number;
  slug: string;
  title: string;
  provider: ContestProvider;
  startsAt: string;
  durationMinutes: number;
  published?: boolean;
  isSaved?: boolean;
  registrationFee?: number;
}

export interface ProblemStat {
  label: string;
  title: string;
  solved: boolean;
  tries: number;
  penalty: number;
  firstSolved?: boolean;
  /** Contest minute of the accepted run, when the provider reports it. */
  solvedAtMinute?: number;
  /** Submissions still hidden by a standings freeze. */
  pending?: number;
}

export interface UnifiedStandingsRow {
  originalRank: number | string;
  displayRank: number | string;
  teamName: string;
  institution: string;
  score: number;
  penalty: number;
  problems: ProblemStat[];
  skippedTeams?: UnifiedStandingsRow[];
}

export interface UnifiedStandingsResponse {
  contest: UnifiedContest;
  problems: { label: string; title: string; solvedBy: number; attemptedBy: number }[];
  standings: UnifiedStandingsRow[];
  isSaved?: boolean;
  savedAt?: string;
  /** The provider reported frozen standings when this board was loaded. */
  frozen?: boolean;
  /** The contest had not ended when this board was loaded. */
  inProgress?: boolean;
}

export function isMistTeam(teamName: string, institution: string): boolean {
  const teamLower = (teamName || '').toLowerCase().trim();
  const instLower = (institution || '').toLowerCase().trim();
  return (
    teamLower.startsWith('mist_') ||
    instLower === 'mist' ||
    instLower.includes('military institute of science')
  );
}

export function processCustomRanks(rows: UnifiedStandingsRow[]): UnifiedStandingsRow[] {
  let currentRank = 1;
  const seenUniversities = new Set<string>();
  const universityToMainTeam = new Map<string, UnifiedStandingsRow>();
  const output: UnifiedStandingsRow[] = [];

  rows.forEach(row => {
    const institutionLower = (row.institution || '').toLowerCase().trim();
    const teamLower = (row.teamName || '').toLowerCase().trim();

    const isMist = isMistTeam(row.teamName, row.institution);

    if (isMist) {
      row.displayRank = '-';
      row.skippedTeams = [];
      output.push(row);
    } else {
      if (institutionLower && seenUniversities.has(institutionLower)) {
        row.displayRank = '-';
        const mainTeam = universityToMainTeam.get(institutionLower);
        if (mainTeam) {
          if (!mainTeam.skippedTeams) {
            mainTeam.skippedTeams = [];
          }
          mainTeam.skippedTeams.push(row);
        }
      } else {
        row.displayRank = currentRank;
        currentRank++;
        if (institutionLower) {
          seenUniversities.add(institutionLower);
          universityToMainTeam.set(institutionLower, row);
        }
        row.skippedTeams = [];
        output.push(row);
      }
    }
  });

  return output;
}

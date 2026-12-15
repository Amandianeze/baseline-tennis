export interface SideStats {
  points: number;
  aces: number;
  doubleFaults: number;
  winners: number;
  /** Shots hit out or into the net. */
  errors: number;
  firstIn: number;
  firstTotal: number;
}

export interface MatchStats {
  /** Index 0 is you, 1 is the opponent. */
  side: [SideStats, SideStats];
  longestRally: number;
}

const blank = (): SideStats => ({ points: 0, aces: 0, doubleFaults: 0, winners: 0, errors: 0, firstIn: 0, firstTotal: 0 });

export const newStats = (): MatchStats => ({ side: [blank(), blank()], longestRally: 0 });

export const firstServePct = (s: SideStats): number => (s.firstTotal ? Math.round((100 * s.firstIn) / s.firstTotal) : 0);

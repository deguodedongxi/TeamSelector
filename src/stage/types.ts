export interface StageTeam {
  id: string;
  name: string;
  color: string;
}

export interface StageProps {
  /** Teams still in the pot. */
  teams: StageTeam[];
  /** Number of teams in the whole lottery (keeps ball size stable). */
  total: number;
  /** Set while a draw runs; the stage animates towards this team. */
  draw: { id: string; seq: number } | null;
  onDone: () => void;
  dark: boolean;
}

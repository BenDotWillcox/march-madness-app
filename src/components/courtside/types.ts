export const MAX_PICKS = 16;
export const MAX_PICK_LENGTH = 40;
export const MAX_BETTOR_LENGTH = 24;

export type BoardTeam = {
  id: string;
  name: string;
  logo: string;
  color: string;
};

export type CourtsidePick = {
  id: string;
  teamA: string;
  teamB: string;
  pick: string;
  bettor: string;
};

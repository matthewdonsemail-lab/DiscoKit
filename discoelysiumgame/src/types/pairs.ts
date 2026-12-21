// data/pairs.json (scripts/pairSkills.py): each skill's game lines next to the messages they matched.
export interface ChatLine {
  who: string;
  text: string;
}

export interface Pair {
  situation: string;
  sharedWords: string[];
  game: { text: string; conversation: string; before: ChatLine | null; after: ChatLine | null };
  you: {
    platform: string;
    at?: string;
    place?: string;
    with?: string[];
    lines: ChatLine[];
    before: ChatLine[];
    after: ChatLine[];
  };
}

export interface SkillPairs {
  skill: string;
  attribute: string;
  pairs: Pair[];
}

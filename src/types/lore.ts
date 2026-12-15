import type { TrackId } from './audio';
import type { ActId, CharacterId, MajorChoiceId } from './story';

export interface SketchArtwork {
  id: string;
  title: string;
  act: ActId;
  subtitle: string;
  peytonNote: string;
  svgMarkup: string;
}

export interface JournalEntry {
  id: string;
  act: ActId;
  dateLabel: string;
  title: string;
  body: string;
  moodTag: string;
}

export interface CharacterBio {
  id: Exclude<CharacterId, 'peyton'>;
  name: string;
  role: string;
  age: string;
  themeColor: string;
  quote: string;
  baseSummary: string;
  highTrustNote: string;
  lowTrustNote: string;
}

export interface VinylRecord {
  trackId: TrackId;
  title: string;
  artist: string;
  label: string;
  year: string;
  side: 'A' | 'B';
  sleeveColor: string;
  accentColor: string;
  linerNote: string;
}

export interface ChoiceSummaryItem {
  choiceId: MajorChoiceId;
  act: ActId;
  promptTitle: string;
  optionA: { id: string; label: string };
  optionB: { id: string; label: string };
}

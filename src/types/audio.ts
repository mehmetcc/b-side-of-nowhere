export type TrackId =
  | 'october_static'
  | 'velvet_feedback'
  | 'burn_the_feedback'
  | 'ghost_on_91_7'
  | 'moms_vinyl'
  | 'pier_rain_elegy'
  | 'needle_in_the_red'
  | 'people_always_leave';

export type AmbientId =
  | 'autumn_wind'
  | 'club_murmur'
  | 'coastal_rain'
  | 'radio_static'
  | 'storm_rooftop'
  | 'silence';

export type SfxId =
  | 'chalk_hover'
  | 'ink_click'
  | 'page_turn'
  | 'consequence_chime'
  | 'walkman_click'
  | 'rewind_start'
  | 'rewind_stop'
  | 'glass_shatter'
  | 'amp_spark'
  | 'footstep'
  | 'lightning_crack'
  | 'tape_splice';

export interface TrackMetadata {
  id: TrackId;
  title: string;
  artist: string;
  album: string;
  year: string;
  bpm: number;
  mood: string;
  description: string;
  durationLabel: string;
}

import type { CharacterBio, ChoiceSummaryItem } from '../../types';

export const CHARACTER_BIOS: CharacterBio[] = [
  {
    id: 'jude',
    name: 'Jude',
    role: 'Bandmate, Drummer & Rhythm Guitarist',
    age: '20',
    themeColor: '#6b92c4',
    quote: '“Just like October, Vance—don’t hold back.”',
    baseSummary:
      'Patched denim jacket with a fraying Replacements patch, dark curls damp from harbor mist, and split knuckles he won’t explain. Jude pawned his Ampeg B-15 at Tidewater Pawn for $340 the night Mara vanished—trying to buy the band’s tapes out from under Julian Cross’s debt runners.',
    highTrustNote:
      'He stopped flinching at every headlight and trusted you with the ugly truth of Tuesday night on Pier 4.',
    lowTrustNote:
      'His jaw’s locked and his gig bag’s slung high—convinced you’re putting him on trial right before the lights go down.',
  },
  {
    id: 'sloane',
    name: 'Sloane',
    role: 'Sound Engineer & KPINE 91.7 DJ',
    age: '21',
    themeColor: '#d99b38',
    quote: '“Flip Patch 7B and that talkback mic routes straight past the limiter onto 91.7.”',
    baseSummary:
      'Mustard-ochre jacket, crooked studio headphones, and thick LSAT prep manuals stacked beside a portable broadcast mixer. Sloane guards the soundbooth at The Static Room and knows every dead-air frequency in Pinehaven better than Julian Cross does.',
    highTrustNote:
      'She slid you her KPINE booth keycard and wired Patch 7B wide open so you wouldn’t face the darkroom alone.',
    lowTrustNote:
      'Both headphones are clamped back over her ears—she won’t risk her future on a hunch unless you bring her hard proof.',
  },
  {
    id: 'cole',
    name: 'Cole',
    role: 'The Static Room Bartender & Amp Tech',
    age: '48',
    themeColor: '#c47747',
    quote: '“I’ve been hauling amps for Vance women since your mom could barely lift a Telecaster.”',
    baseSummary:
      'Weathered brown leather jacket, scarred knuckles behind the bar, and silver threading through his hair. Cole ran sound for Elena Mercer back in ’89 and has been fighting off Julian Cross’s delinquent tax liens to keep Pinehaven’s last honest stage open.',
    highTrustNote:
      'He poured ginger ale without charging, backed your set with his own DI box, and stayed shoulder-to-shoulder against the rooftop gale.',
    lowTrustNote:
      'He’s gone quiet behind the pint glasses—carrying thirty years of loyalty and wondering if your wrecking ball will bury the club.',
  },
  {
    id: 'mara',
    name: 'Mara Vance',
    role: 'Missing Best Friend & Tape Archivist',
    age: '19',
    themeColor: '#57a8b5',
    quote: '“Play the B-side on 91.7 and burn his whole myth down.”',
    baseSummary:
      'Faded ’88 teal Dodge van ("TRUST ANALOG, NOT LANDLORDS"), eyeliner left on Peyton’s sink, and crooked stars drawn on every cassette J-card. Sixteen days ago Mara broke into the KPINE vault for Elena’s 1989 master reel—and vanished after leaving her 4-track warning under the dash on Pier 4.',
    highTrustNote:
      'Every tape splice and Polaroid she hid along the coast feels like her hand steadying yours at the console.',
    lowTrustNote:
      'Her voice on Track 4 rattles through coastal static, a warning you only half-decoded before the headlights closed in.',
  },
  {
    id: 'julian',
    name: 'Julian Cross',
    role: 'KPINE 91.7 Owner & Record Producer',
    age: '51',
    themeColor: '#9aaec7',
    quote: '“Nobody ever wins a fight against static, Miss Vance.”',
    baseSummary:
      'Tailored charcoal overcoat, untouched sparkling water in the VIP booth, and a red-safelit darkroom behind 91.7 FM. Julian stripped Elena Mercer’s publishing thirty years ago, locked her B-side inside a steel vault, and holds a tax-lien foreclosure over Cole’s Static Room.',
    highTrustNote:
      'He’s leaning across the darkroom table with a crisp NDA, convinced he can buy your silence the way he bought the rest of Pinehaven.',
    lowTrustNote:
      'The polished executive smile has cracked—behind the red glass he sees Elena’s daughter coming to tear down thirty years of theft.',
  },
  {
    id: 'elena',
    name: 'Elena Mercer',
    role: 'Peyton’s Late Mother & Songwriter',
    age: 'Forever 27 on Tape',
    themeColor: '#e8b365',
    quote: '“Side A is the life they expect you to play clean. Side B is every crooked chord you kept alive in the dark.”',
    baseSummary:
      'Recorded three hundred private-press copies of "Cedar & Gold" in Portland in September 1989 before Pinehaven forgot she ever held a twelve-string. She left Peyton a 1963 red Mercury Comet, a silver Walkman, and an unmastered B-side waiting in the dark.',
    highTrustNote:
      'At the sunlit turntable inside the memory corridor, her smile feels warm enough to let October finally become November.',
    lowTrustNote:
      'Every forced rewind pulls her echo closer to tape hiss—tempting you to freeze inside a song that already ended.',
  },
];

export const MAJOR_CHOICE_SUMMARY_META: ChoiceSummaryItem[] = [
  {
    choiceId: 'choice_act1_jude_debt',
    act: 1,
    promptTitle: 'Jude’s Tidewater Pawn Receipt',
    optionA: {
      id: 'cover_for_jude',
      label: 'Covered for Jude (Blown Tube Story)',
    },
    optionB: {
      id: 'force_the_truth',
      label: 'Forced Jude to Tell Cole the Truth',
    },
  },
  {
    choiceId: 'choice_act2_open_mic',
    act: 2,
    promptTitle: 'The Static Room Open Mic',
    optionA: {
      id: 'expose_julian_live',
      label: 'Exposed Julian Cross Live Over the PA',
    },
    optionB: {
      id: 'protect_the_club',
      label: 'Protected the Club & Spared Cole’s Lease',
    },
  },
  {
    choiceId: 'choice_act3_jude_promise',
    act: 3,
    promptTitle: 'At the Rotted Rail on Pier 4',
    optionA: {
      id: 'run_away_together',
      label: 'Promised to Drive South Together',
    },
    optionB: {
      id: 'finish_this_alone',
      label: 'Chose to Finish the Broadcast Alone',
    },
  },
  {
    choiceId: 'choice_act4_broadcast_deal',
    act: 4,
    promptTitle: 'KPINE 91.7 Red Darkroom Ultimatum',
    optionA: {
      id: 'broadcast_side_b',
      label: 'Put the B-Side Live Into the Red',
    },
    optionB: {
      id: 'take_devils_bargain',
      label: 'Took Julian’s Deal to Save Cole & Jude',
    },
  },
];

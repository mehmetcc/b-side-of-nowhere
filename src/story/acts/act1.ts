import type { ActScript } from '../../types';

export const act1Script: ActScript = {
  act: 1,
  title: 'Side A: October Static',
  subtitle: "Peyton's Bedroom & Autumn Driveway",
  epigraph:
    'Every cassette remembers the thumb that stopped it. Towns like Gray Harbor just bury theirs on the B-side.',
  initialObjective:
    "Check your room and driveway, then talk to Jude by the 1963 Mercury Comet before tonight's showcase.",
  defaultTrack: 'october_static',

  hotspots: {
    act1_turntable: {
      id: 'act1_turntable',
      label: "Mom's Turntable",
      action: 'LISTEN',
      dialogueStartNodeId: 'turntable_entry',
    },
    act1_sketch_wall: {
      id: 'act1_sketch_wall',
      label: 'Charcoal Wall Mural',
      action: 'LOOK',
      dialogueStartNodeId: 'sketch_wall_entry',
    },
    act1_walkman: {
      id: 'act1_walkman',
      label: "Mom's 1984 Walkman",
      action: 'USE',
      dialogueStartNodeId: 'walkman_entry',
    },
    act1_vinyl_crate: {
      id: 'act1_vinyl_crate',
      label: 'Milk Crate of 7-Inches',
      action: 'LOOK',
      dialogueStartNodeId: 'vinyl_crate_entry',
    },
    act1_voicemail_phone: {
      id: 'act1_voicemail_phone',
      label: 'Answering Machine (3 Unread)',
      action: 'LISTEN',
      dialogueStartNodeId: 'voicemail_entry',
    },
    act1_closet_mirror: {
      id: 'act1_closet_mirror',
      label: 'Closet Mirror & Leather Jacket',
      action: 'LOOK',
      dialogueStartNodeId: 'closet_mirror_entry',
    },
    act1_gig_flyer: {
      id: 'act1_gig_flyer',
      label: 'The Static Room Flyer',
      action: 'LOOK',
      dialogueStartNodeId: 'gig_flyer_entry',
    },
    act1_jude_jacket: {
      id: 'act1_jude_jacket',
      label: "Jude's Patched Denim Jacket",
      action: 'LOOK',
      dialogueStartNodeId: 'jude_jacket_entry',
    },
    act1_mailbox: {
      id: 'act1_mailbox',
      label: 'Driveway Mailbox',
      action: 'USE',
      dialogueStartNodeId: 'mailbox_entry',
    },
    act1_comet_calm: {
      id: 'act1_comet_calm',
      label: 'Sit on the Comet Hood',
      action: 'SIT',
      dialogueStartNodeId: 'calm_comet_entry',
      isMomentOfCalm: true,
      momentOfCalmId: 'calm_act1_comet',
    },
    act1_jude_talk: {
      id: 'act1_jude_talk',
      label: 'Jude (by the Comet)',
      action: 'TALK',
      dialogueStartNodeId: 'jude_entry',
    },
    act1_comet_drive: {
      id: 'act1_comet_drive',
      label: '1963 Mercury Comet (Drive to The Static Room)',
      action: 'USE',
      dialogueStartNodeId: 'comet_drive_entry',
      condition: { flag: 'flag_act1_ready_to_drive' },
      isExitToNextAct: true,
    },
  },

  momentOfCalm: {
    id: 'calm_act1_comet',
    title: 'Hood of the 1963 Mercury Comet',
    trackId: 'october_static',
    durationSeconds: 26,
    lines: [
      'The hood steel is still warm where late sun caught the clearcoat, even with harbor wind cutting in off the sound like salt and wet cedar.',
      'Birch leaves drop onto the wipers in slow amber ticks—nature trying to keep ninety-two BPM on a busted metronome.',
      'Sixteen days since Mara vanished, and the whole block feels stuck between songs. Nobody on Gray Harbor Drive moves unless you push them.',
      "Under your ribs, Mom's open-D chord sits quiet like copper wire. Breathe out slow enough and the hum behind your eyes stops sounding like a siren.",
      'Five minutes before the noise starts up again. Five minutes where nobody packs a bag.',
    ],
  },

  dialogues: {
    // -------------------------------------------------------------------------
    // 1. act1_turntable — Mom's Turntable
    // -------------------------------------------------------------------------
    turntable_entry: {
      id: 'turntable_entry',
      speaker: 'peyton',
      mood: 'vulnerable',
      cameraFocus: 'hotspot',
      text: "Mom's Dual 1219 still sits on the milk-crate shelf like nobody had the guts to unplug it. Strobe dots on the platter rim glow dull amber against the dust.",
      options: [
        {
          id: 'turntable_opt_play',
          text: 'Flip the 1989 7-inch ("Cedar & Gold") to Side B and drop the needle.',
          condition: { notFlag: 'flag_act1_vinyl_shattered' },
          effects: {
            unlockVinyl: 'moms_vinyl',
            playTrack: 'moms_vinyl',
            playSfx: 'walkman_click',
            setFlag: { flag_act1_heard_moms_vinyl: true },
          },
          nextNodeId: 'turntable_play_intact',
        },
        {
          id: 'turntable_opt_sleeve_note',
          text: "Slide out the inner sleeve and trace Elena's handwritten note.",
          condition: { notFlag: 'flag_act1_vinyl_shattered' },
          effects: {
            addClue: 'clue_elena_bside_note',
            playSfx: 'page_turn',
            setFlag: { flag_act1_read_elena_note: true },
          },
          nextNodeId: 'turntable_sleeve_note',
        },
        {
          id: 'turntable_opt_memory',
          text: 'Leave the tonearm parked. Rest your palm on the walnut plinth.',
          condition: { notFlag: 'flag_act1_vinyl_shattered' },
          nextNodeId: 'turntable_memory_intact',
        },
        {
          id: 'turntable_opt_shattered_look',
          text: 'Look at the shattered halves of "Cedar & Gold" on the mat.',
          condition: { flag: 'flag_act1_vinyl_shattered' },
          nextNodeId: 'turntable_shattered_grief',
        },
        {
          id: 'turntable_opt_shattered_leave',
          text: 'Drop the dust cover. Not right now.',
          condition: { flag: 'flag_act1_vinyl_shattered' },
          nextNodeId: null,
        },
      ],
    },

    turntable_play_intact: {
      id: 'turntable_play_intact',
      speaker: 'peyton',
      mood: 'warm',
      text: 'I lift the 45 off the felt, flip it past the radio-clean A-side, and cue the groove. Two seconds of dust crackle, then that loose acoustic G chord fills the bedroom. Mom used to sit cross-legged right here, pressing my kid fingers onto the strings until I stopped flinching—swearing callouses were just armor you grew yourself.',
      nextNodeId: 'turntable_play_intact_2',
    },

    turntable_play_intact_2: {
      id: 'turntable_play_intact_2',
      speaker: 'peyton',
      mood: 'guarded',
      text: "Three hundred copies out of a Portland pressing plant, September '89. Everyone in Gray Harbor forgot Elena Mercer played guitar before she became a hospital chart. Side A was for the label scouts. Side B is ours.",
      nextNodeId: null,
    },

    turntable_sleeve_note: {
      id: 'turntable_sleeve_note',
      speaker: 'peyton',
      mood: 'vulnerable',
      text: "The cream paper sleeve is soft as old flannel at the thumb notch. Inside the seam, Mom's blue fountain-pen cursive slants beside a stamped date—9/17/89—and a jagged star Mara later traced over in silver ink.",
      nextNodeId: 'turntable_sleeve_note_2',
    },

    turntable_sleeve_note_2: {
      id: 'turntable_sleeve_note_2',
      speaker: 'peyton',
      mood: 'warm',
      text: "\"'Side A is the life they expect you to play clean. Side B is every crooked chord you kept alive in the dark. Don't let Cross shelve the tape, Pey—or anybody else. —E.'\" Even from sixteen years back, her handwriting still reads like a dare.",
      nextNodeId: null,
    },

    turntable_memory_intact: {
      id: 'turntable_memory_intact',
      speaker: 'peyton',
      mood: 'neutral',
      text: 'Faint white ring in the walnut where she parked her mug of burnt French roast while transcribing chords off cassette. Back then, the worst crisis in this room was a worn-out stylus.',
      nextNodeId: null,
    },

    turntable_shattered_grief: {
      id: 'turntable_shattered_grief',
      speaker: 'peyton',
      mood: 'desperate',
      text: "The black wax snapped straight through the third verse—right where Mom laughs under her breath before the bridge. You can't superglue a groove. The needle would just tear itself apart on the seam.",
      nextNodeId: 'turntable_shattered_grief_2',
    },

    turntable_shattered_grief_2: {
      id: 'turntable_shattered_grief_2',
      speaker: 'peyton',
      mood: 'vulnerable',
      text: "Behind my eyes, a sharp metallic pinch tightens like a Walkman capstan fighting slack tape. If I rewind back to the driveway before Jude's elbow clipped the sleeve... I don't have to leave her in pieces.",
      nextNodeId: null,
    },

    // -------------------------------------------------------------------------
    // 2. act1_sketch_wall — Charcoal Mural "PEOPLE ALWAYS LEAVE"
    // -------------------------------------------------------------------------
    sketch_wall_entry: {
      id: 'sketch_wall_entry',
      speaker: 'peyton',
      mood: 'guarded',
      cameraFocus: 'hotspot',
      text: 'Charcoal dust stains the plaster beside my headboard—tangled power lines, battered Strat headstocks, and five blocky letters I ground into the wall at sixteen: PEOPLE ALWAYS LEAVE.',
      options: [
        {
          id: 'sketch_wall_trace_mara',
          text: 'Touch the smudged portrait of Mara laughing beside the wall.',
          nextNodeId: 'sketch_wall_mara',
        },
        {
          id: 'sketch_wall_step_back',
          text: 'Read the sentence like an inventory check.',
          nextNodeId: 'sketch_wall_inventory',
        },
      ],
    },

    sketch_wall_mara: {
      id: 'sketch_wall_mara',
      speaker: 'peyton',
      mood: 'vulnerable',
      text: "Mara hated that slogan. Every time she crashed on my floor after a terrible show, she'd draw a tiny middle finger next to the E in LEAVE with waterproof eyeliner. Sixteen days since her teal van turned up locked at the north pier, and her eyeliner's still sitting on my sink.",
      nextNodeId: null,
    },

    sketch_wall_inventory: {
      id: 'sketch_wall_inventory',
      speaker: 'peyton',
      mood: 'angry',
      text: "Mom went first—quiet as tape running off the reel. Dad packed for Chicago and started mailing guilt by certified check. Now Mara's gone, and Jude can't look me in the face without flinching. It's not cynicism if the math keeps checking out.",
      nextNodeId: null,
    },

    // -------------------------------------------------------------------------
    // 3. act1_walkman — Mom's Cracked 1984 Walkman
    // -------------------------------------------------------------------------
    walkman_entry: {
      id: 'walkman_entry',
      speaker: 'peyton',
      mood: 'guarded',
      cameraFocus: 'hotspot',
      autoEffects: {
        unlockSketch: 'sketch_broken_vinyl',
        playSfx: 'walkman_click',
      },
      text: "Mom's silver 1984 Sony Walkman sits on my blotter, hairline crack across the cassette window, chrome REW button rubbed down to brass. Even with empty battery springs, picking it up sends a cold copper hum straight behind my eyes.",
      options: [
        {
          id: 'walkman_opt_headache',
          text: 'Press the rewind latch and test the ache behind your temples.',
          nextNodeId: 'walkman_rewind_tease',
        },
        {
          id: 'walkman_opt_note',
          text: 'Check the masking-tape label stuck inside the battery door.',
          nextNodeId: 'walkman_label',
        },
      ],
    },

    walkman_rewind_tease: {
      id: 'walkman_rewind_tease',
      speaker: 'peyton',
      mood: 'desperate',
      text: "A sharp click—and for half a beat the wind outside my window inhales backward. Ever since the night Mara vanished, whenever something breaks that shouldn't, I feel the whole block waiting on [R] like slack tape.",
      nextNodeId: 'walkman_warning',
    },

    walkman_label: {
      id: 'walkman_label',
      speaker: 'peyton',
      mood: 'vulnerable',
      text: "Mom's blue Sharpie inside the battery door: 'Peyton — nothing rewinds for free. Pull too hard and the oxide flakes off.' I used to think she meant my Pearl Jam bootlegs.",
      nextNodeId: 'walkman_warning',
    },

    walkman_warning: {
      id: 'walkman_warning',
      speaker: 'peyton',
      mood: 'neutral',
      text: 'I shove the Walkman into my jacket pocket anyway. Out here, nobody turns down a second take.',
      nextNodeId: null,
    },

    // -------------------------------------------------------------------------
    // 4. act1_vinyl_crate — Milk Crate of Underground 7-Inches
    // -------------------------------------------------------------------------
    vinyl_crate_entry: {
      id: 'vinyl_crate_entry',
      speaker: 'peyton',
      mood: 'warm',
      cameraFocus: 'hotspot',
      autoEffects: {
        addClue: 'clue_mara_bside_note',
      },
      text: 'A green dairy crate jammed with Pacific Northwest 7-inches—Static Choir, Glass Marigold, Harbor & Pine—sleeves held together with duct tape and safety pins.',
      nextNodeId: 'vinyl_crate_detail',
    },

    vinyl_crate_detail: {
      id: 'vinyl_crate_detail',
      speaker: 'peyton',
      mood: 'vulnerable',
      text: "Half of them have Mara's crooked ink stars in the corner: 'B-side clears the A-side by a mile, fight me —M.' Right up front sits Mom's 'Cedar & Gold' 7-inch, tucked beside my gig bag for tonight.",
      nextNodeId: null,
    },

    // -------------------------------------------------------------------------
    // 5. act1_voicemail_phone — Three Unread Voicemails from Dad in Chicago
    // -------------------------------------------------------------------------
    voicemail_entry: {
      id: 'voicemail_entry',
      speaker: 'peyton',
      mood: 'guarded',
      cameraFocus: 'hotspot',
      text: "Dad's beige Panasonic answering machine sits by my lamp, microcassette window scuffed cloudy. The 312 area code never changes—only how long I let it blink.",
      options: [
        {
          id: 'voicemail_opt_listen',
          text: 'Hit PLAY on the three blinking Chicago messages.',
          condition: { notFlag: 'flag_act1_erased_voicemails' },
          effects: { playSfx: 'ink_click' },
          nextNodeId: 'voicemail_msg_1',
        },
        {
          id: 'voicemail_opt_skip',
          text: 'Leave the red LED blinking and step away.',
          condition: { notFlag: 'flag_act1_erased_voicemails' },
          nextNodeId: 'voicemail_skip_msg',
        },
        {
          id: 'voicemail_opt_erased_check',
          text: 'Tap PLAY on the erased cassette.',
          condition: { flag: 'flag_act1_erased_voicemails' },
          effects: { playSfx: 'walkman_click' },
          nextNodeId: 'voicemail_erased_aftermath',
        },
        {
          id: 'voicemail_opt_erased_leave',
          text: 'Leave the silent machine alone.',
          condition: { flag: 'flag_act1_erased_voicemails' },
          nextNodeId: null,
        },
      ],
    },

    voicemail_msg_1: {
      id: 'voicemail_msg_1',
      speaker: 'narrator',
      speakerLabel: 'Voicemail #1 — Oct 2, 10:47 PM (Chicago)',
      mood: 'neutral',
      text: '"[BEEP] Hey, Pey, it\'s Dad. Just landed at O\'Hare—sorry I missed your, uh, nineteenth? Wait, no, that was September. Anyway, saw the electric bill hit autopay twice. I\'ll fly out once Q3 wraps, okay? Don\'t let the porch gutter freeze before I get there."',
      options: [
        {
          id: 'voicemail_m1_next',
          text: 'Hit NEXT. Play message two (Oct 9).',
          effects: { playSfx: 'ink_click' },
          nextNodeId: 'voicemail_msg_2',
        },
        {
          id: 'voicemail_m1_stop',
          text: "Hit STOP. That's enough Dad for one night.",
          nextNodeId: 'voicemail_skip_msg',
        },
      ],
    },

    voicemail_msg_2: {
      id: 'voicemail_msg_2',
      speaker: 'narrator',
      speakerLabel: 'Voicemail #2 — Oct 9, 4:15 PM (Chicago)',
      mood: 'neutral',
      text: '"[BEEP] Peyton, pick up if you\'re home. A neighbor texted me that Mara\'s van turned up empty down at the pier—look, I know she\'s your best friend, kiddo, and I\'m sorry. Just... lock the deadbolt and let me wire you grocery money so you\'re not wandering Harbor Row at night."',
      nextNodeId: 'voicemail_msg_2_react',
    },

    voicemail_msg_2_react: {
      id: 'voicemail_msg_2_react',
      speaker: 'peyton',
      mood: 'vulnerable',
      text: 'Two days after Mara vanished and he still couldn\'t get on a plane—just "kiddo" and a wire transfer through copper line. I spent that whole week sleeping with a softball bat by the door and a towel shoved under the draft.',
      options: [
        {
          id: 'voicemail_m2_next',
          text: 'Hit NEXT. Play message three (Tonight).',
          effects: { playSfx: 'ink_click' },
          nextNodeId: 'voicemail_msg_3',
        },
        {
          id: 'voicemail_m2_stop',
          text: "Hit STOP before tonight's message.",
          nextNodeId: 'voicemail_skip_msg',
        },
      ],
    },

    voicemail_msg_3: {
      id: 'voicemail_msg_3',
      speaker: 'narrator',
      speakerLabel: 'Voicemail #3 — Tonight, 5:42 PM (Chicago)',
      mood: 'neutral',
      text: '"[BEEP] Peyton, hey. The realtor in Gray Harbor called my office about the delinquent lease notice. Look, we haven\'t talked since August, I get it—but if you\'d just let me put down a deposit on a studio in Evanston, you wouldn\'t have to sit in that damp house alone anymore."',
      nextNodeId: 'voicemail_decision',
    },

    voicemail_decision: {
      id: 'voicemail_decision',
      speaker: 'peyton',
      mood: 'angry',
      text: "'That damp house.' Like Mom didn't spend twelve winters painting the baseboards marigold yellow. He treats walking out like a lease transfer you fix with a cashier's check—and somehow the worst part is my thumb still hovers over the plastic.",
      options: [
        {
          id: 'voicemail_opt_save',
          text: 'Save the messages. Leave his voice on the tape.',
          effects: {
            setFlag: { flag_act1_saved_voicemails: true },
            clearFlags: ['flag_act1_erased_voicemails'],
            playSfx: 'ink_click',
            showConsequence:
              "You saved Dad's three Chicago voicemails—keeping the static rather than letting the house go dead quiet.",
          },
          nextNodeId: 'voicemail_saved_react',
        },
        {
          id: 'voicemail_opt_erase',
          text: 'Hold ERASE. Wipe Chicago off the reel.',
          effects: {
            setFlag: { flag_act1_erased_voicemails: true },
            clearFlags: ['flag_act1_saved_voicemails'],
            playSfx: 'walkman_click',
            showConsequence:
              'You erased all three voicemails. If Richard Vance wants a daughter in Gray Harbor, he can drive out himself.',
          },
          nextNodeId: 'voicemail_erased_react',
        },
      ],
    },

    voicemail_saved_react: {
      id: 'voicemail_saved_react',
      speaker: 'peyton',
      mood: 'vulnerable',
      text: "I tap SAVE and let the red LED settle back to a steady blink. Pathetic, maybe—hoarding three excuses in a plastic box just so the hallway doesn't feel completely dead when I lock up.",
      nextNodeId: null,
    },

    voicemail_erased_react: {
      id: 'voicemail_erased_react',
      speaker: 'peyton',
      mood: 'angry',
      text: 'Two seconds of high-speed tape hiss, then a hard mechanical clunk. Zero messages. My chest feels lighter and hollower at the exact same time.',
      nextNodeId: null,
    },

    voicemail_skip_msg: {
      id: 'voicemail_skip_msg',
      speaker: 'peyton',
      mood: 'guarded',
      text: "I pull my hand back. Erase it and the quiet gets too loud; answer it and I'll say something neither of us can splice out later.",
      nextNodeId: null,
    },

    voicemail_erased_aftermath: {
      id: 'voicemail_erased_aftermath',
      speaker: 'peyton',
      mood: 'neutral',
      text: 'Just blank hiss and the click of auto-stop. Nobody from Chicago is coming down Highway 101 tonight.',
      nextNodeId: null,
    },

    // -------------------------------------------------------------------------
    // 6. act1_closet_mirror — Closet Mirror & Vintage Leather Jacket
    // -------------------------------------------------------------------------
    closet_mirror_entry: {
      id: 'closet_mirror_entry',
      speaker: 'peyton',
      mood: 'guarded',
      cameraFocus: 'hotspot',
      text: "Silvering's peeling along the bottom edge of the closet mirror. A nineteen-year-old with dark-ringed eyes, chipped black polish, and faded red flannel glares back like she's already spoiling for a fight.",
      nextNodeId: 'closet_mirror_jacket',
    },

    closet_mirror_jacket: {
      id: 'closet_mirror_jacket',
      speaker: 'peyton',
      mood: 'warm',
      text: "Beside it hangs Mom's '88 moto jacket—heavy cowhide, frayed crimson lining, safety pins over a bleached CBGB patch. Zipping it up pulls my shoulders an inch straighter. Doesn't fix a damn thing, sure. Keeps the coastal wind out, though.",
      nextNodeId: null,
    },

    // -------------------------------------------------------------------------
    // 7. act1_gig_flyer — The Static Room Flyer
    // -------------------------------------------------------------------------
    gig_flyer_entry: {
      id: 'gig_flyer_entry',
      speaker: 'peyton',
      mood: 'neutral',
      cameraFocus: 'hotspot',
      autoEffects: {
        addClue: 'clue_julian_buyout',
        playSfx: 'page_turn',
      },
      text: "Masking-taped above my amp stack: a neon-pink Xerox flyer for tonight's 9 PM showcase at The Static Room. Sloane slashed a postscript across the bottom in red felt-tip.",
      nextNodeId: 'gig_flyer_note',
    },

    gig_flyer_note: {
      id: 'gig_flyer_note',
      speaker: 'peyton',
      mood: 'angry',
      text: "'P — Julian Cross is hanging around Cole's office tonight with a buyout for the club AND the 91.7 tape vault. Don't bail on soundcheck. —S.' Awesome. A vulture in a wool overcoat trying to flip the only room in town that still smells like honest feedback.",
      nextNodeId: null,
    },

    // -------------------------------------------------------------------------
    // 8. act1_jude_jacket — Jude's Patched Denim Jacket
    // -------------------------------------------------------------------------
    jude_jacket_entry: {
      id: 'jude_jacket_entry',
      speaker: 'peyton',
      mood: 'vulnerable',
      cameraFocus: 'hotspot',
      text: "Jude's beat-up denim jacket is still slung over my desk chair, crooked Replacements patch fraying off the shoulder. Walking past it hits you with clove smoke, salt rain, and copper bass strings.",
      nextNodeId: 'jude_jacket_2',
    },

    jude_jacket_2: {
      id: 'jude_jacket_2',
      speaker: 'peyton',
      mood: 'guarded',
      text: "He dropped it here at two in the morning the night Mara's van went missing, knuckles split open, refusing to tell me who he swung at. Four days of radio silence later, he shows up leaning on my fender like we just got back from coffee.",
      nextNodeId: null,
    },

    // -------------------------------------------------------------------------
    // 9. act1_mailbox — Driveway Mailbox
    // -------------------------------------------------------------------------
    mailbox_entry: {
      id: 'mailbox_entry',
      speaker: 'peyton',
      mood: 'guarded',
      cameraFocus: 'hotspot',
      autoEffects: {
        addClue: 'clue_eviction_notice',
        setFlag: { flag_act1_checked_mailbox: true },
        playSfx: 'page_turn',
      },
      text: 'The tin mailbox hinge shrieks like bad feedback. Wedged under hardware-store circulars sits an envelope stamped in ugly red ink: FINAL NOTICE — DELINQUENT RENT / 14 DAYS TO VACATE.',
      nextNodeId: 'mailbox_pawn_corner',
    },

    mailbox_pawn_corner: {
      id: 'mailbox_pawn_corner',
      speaker: 'peyton',
      mood: 'angry',
      text: "Wait—stuck behind the notice is a torn window-envelope from Tidewater Pawn & Music down on Harbor Row, crumpled up and shoved in by mistake. Somebody's been pawning gear and hiding the receipt trail.",
      nextNodeId: null,
    },

    // -------------------------------------------------------------------------
    // 10. act1_comet_calm — Moment of Calm on the 1963 Mercury Comet
    // -------------------------------------------------------------------------
    calm_comet_entry: {
      id: 'calm_comet_entry',
      speaker: 'peyton',
      mood: 'warm',
      cameraFocus: 'wide',
      autoEffects: {
        unlockSketch: 'sketch_1963_comet',
        playSfx: 'page_turn',
      },
      text: 'I hop onto the warm red hood of the Comet, pull my sketchbook across my knees, and let the charcoal catch the chrome grille and the amber birches behind it.',
      nextNodeId: null,
    },

    // -------------------------------------------------------------------------
    // 11. act1_jude_talk — Jude by the Mercury Comet (CORE REWIND PUZZLE)
    // -------------------------------------------------------------------------
    jude_entry: {
      id: 'jude_entry',
      speaker: 'jude',
      mood: 'guarded',
      cameraFocus: 'jude',
      autoEffects: {
        captureRewindCheckpoint: true,
      },
      text: "Jude pushes off the Comet's chrome bumper, hands buried in his hoodie, dark curls damp from the harbor mist. \"Before you start swinging, Pey—I made it before seven. We're still playing tonight.\"",
      options: [
        {
          id: 'jude_opt_rewind_catch',
          text: '[Rewind] Step inside his reach and catch Mom\'s 7-inch sleeve before it drops. "Stop, Jude. I already saw the Tidewater Pawn ticket."',
          condition: {
            hasClue: 'clue_pawn_ticket',
            notFlag: 'flag_act1_jude_stage',
          },
          isRewindInsight: true,
          consequenceHint: "Save Mom's vinyl and confront Jude with the pawn receipt.",
          effects: {
            setFlag: { flag_act1_vinyl_saved: true },
            addRewindInsight: 'insight_jude_pawned_amp',
            unlockSketch: 'sketch_jude_amp',
            trustDelta: { jude: 8 },
            playSfx: 'rewind_stop',
            showConsequence:
              "You caught Elena's vinyl before it shattered—and Jude knows you saw the pawn ticket.",
          },
          nextNodeId: 'jude_rewind_caught',
        },
        {
          id: 'jude_opt_push_mara',
          text: '"Four days off the grid after Mara vanished, and that\'s your opener?"',
          condition: {
            notFlag: 'flag_act1_jude_stage',
          },
          nextNodeId: 'jude_arg_mara',
        },
        {
          id: 'jude_opt_ask_rig',
          text: '"The Comet\'s trunk is half empty. Where\'s your Ampeg bass rig?"',
          condition: {
            notFlag: 'flag_act1_jude_stage',
          },
          nextNodeId: 'jude_arg_rig',
        },
        {
          id: 'jude_opt_resume_after_shatter',
          text: 'Glance down at the cracked black pieces in the gravel. "Don\'t run. Tell me why you pawned your amp."',
          condition: {
            flagEquals: { key: 'flag_act1_jude_stage', value: 'shattered' },
          },
          nextNodeId: 'jude_confront_after_shatter',
        },
        {
          id: 'jude_opt_after_choice_cover',
          text: '"You sure you can hold it together in front of Cole tonight?"',
          condition: {
            flag: 'flag_act1_ready_to_drive',
            choiceEquals: { choiceId: 'choice_act1_jude_debt', value: 'cover_for_jude' },
          },
          nextNodeId: 'jude_post_cover',
        },
        {
          id: 'jude_opt_after_choice_truth',
          text: '"You still getting in the car, or are you flaking on Cole too?"',
          condition: {
            flag: 'flag_act1_ready_to_drive',
            choiceEquals: { choiceId: 'choice_act1_jude_debt', value: 'force_the_truth' },
          },
          nextNodeId: 'jude_post_truth',
        },
        {
          id: 'jude_opt_grab_keys',
          text: '"Hop in. Let\'s get to The Static Room before soundcheck closes."',
          condition: {
            flag: 'flag_act1_ready_to_drive',
          },
          nextNodeId: null,
        },
      ],
    },

    jude_arg_mara: {
      id: 'jude_arg_mara',
      speaker: 'jude',
      mood: 'angry',
      text: '"You think I\'m not losing my mind over Mara?" His voice cracks harder than he meant. "Half of Gray Harbor thinks I know what happened on that pier just because I was the last one near her van!"',
      nextNodeId: 'jude_arg_escalate',
    },

    jude_arg_rig: {
      id: 'jude_arg_rig',
      speaker: 'jude',
      mood: 'guarded',
      text: '"I\'ll borrow Cole\'s backup head at the club—it\'s handled." He won\'t look at me, rubbing the scabbed split across his right knuckles. "Can we skip the driveway cross-examination? My gear\'s my problem."',
      nextNodeId: 'jude_arg_escalate',
    },

    jude_arg_escalate: {
      id: 'jude_arg_escalate',
      speaker: 'peyton',
      mood: 'angry',
      text: '"Then quit acting like you\'re skipping town! Everybody in Gray Harbor gets cornered and vanishes—and you left your jacket on my chair like a goodbye note!" I hike my gig bag and Mom\'s 7-inch crate against my hip to block his door.',
      nextNodeId: 'jude_arg_peak',
    },

    jude_arg_peak: {
      id: 'jude_arg_peak',
      speaker: 'jude',
      mood: 'desperate',
      text: '"I\'m not running, Peyton, get out of the—" Jude lunges past the fender for his bass case, misjudges the gap, and his elbow clips straight toward the record sleeve under my arm—',
      options: [
        {
          id: 'jude_peak_rewind_catch',
          text: "[Rewind Insight] Pull Mom's 7-inch clear before his elbow clips it—and snag the slip from his pocket.",
          condition: {
            hasClue: 'clue_pawn_ticket',
            notFlag: 'flag_act1_vinyl_shattered',
          },
          isRewindInsight: true,
          consequenceHint: "Save Mom's vinyl and confront Jude with the pawn receipt.",
          effects: {
            setFlag: { flag_act1_vinyl_saved: true },
            addRewindInsight: 'insight_jude_pawned_amp',
            unlockSketch: 'sketch_jude_amp',
            trustDelta: { jude: 8 },
            playSfx: 'rewind_stop',
            showConsequence:
              "You saved Elena's vinyl just in time—and caught Jude's pawn ticket red-handed.",
          },
          nextNodeId: 'jude_rewind_caught',
        },
        {
          id: 'jude_peak_brace',
          text: 'Try to catch the crate as his jacket catches the sleeve.',
          nextNodeId: 'jude_shatter_moment',
        },
      ],
    },

    jude_shatter_moment: {
      id: 'jude_shatter_moment',
      speaker: 'narrator',
      mood: 'desperate',
      cameraFocus: 'hotspot',
      autoEffects: {
        setFlag: {
          flag_act1_vinyl_shattered: true,
          flag_act1_jude_stage: 'shattered',
        },
        addClue: 'clue_pawn_ticket',
        unlockJournal: 'journal_act1_pawn_secret',
        trustDelta: { jude: -8 },
        playSfx: 'glass_shatter',
        showConsequence:
          "Elena's 1989 vinyl shattered on the gravel—and Jude dropped a Tidewater Pawn ticket.",
      },
      text: "The cardboard sleeve slips and hits the driveway edge-first. A brittle, sickening snap cuts through the yard. Black pieces of Elena's 1989 single scatter across the gravel beside a crumpled pink receipt that fluttered out of Jude's cuff: TIDEWATER PAWN & MUSIC — AMPEG B-15N PORTAFLEX — $340.00.",
      nextNodeId: 'jude_after_shatter',
    },

    jude_after_shatter: {
      id: 'jude_after_shatter',
      speaker: 'peyton',
      mood: 'desperate',
      cameraFocus: 'peyton',
      text: "My throat locks up. Thirty-seven years intact, and Mom's voice is lying in black splinters next to a tire iron. Behind my eyes, the Walkman-capstan ache flares white-hot—two seconds begging to be pulled back with [R] Rewind.",
      options: [
        {
          id: 'jude_opt_force_confront_now',
          text: 'Snatch the pawn ticket out of the gravel anyway. "Why did you sell your Ampeg for $340, Jude?"',
          nextNodeId: 'jude_confront_after_shatter',
        },
        {
          id: 'jude_opt_pause_to_rewind',
          text: 'Kneel by the broken record and press your palm to your aching temple. (Pause to Rewind with [R])',
          effects: {
            setObjective:
              "Press [R] to Rewind before Mom's vinyl shattered—or talk to Jude again to resolve his debt.",
          },
          nextNodeId: null,
        },
      ],
    },

    jude_confront_after_shatter: {
      id: 'jude_confront_after_shatter',
      speaker: 'jude',
      mood: 'vulnerable',
      cameraFocus: 'jude',
      text: '"Peyton... shit, I\'m sorry. I didn\'t mean to hit the sleeve, I swear." He stares at the Tidewater Pawn slip clenched in your fist, shoulders caving. "Give me that back. Please. If Cole finds out I don\'t have a rig—"',
      nextNodeId: 'jude_debt_confession',
    },

    jude_rewind_caught: {
      id: 'jude_rewind_caught',
      speaker: 'peyton',
      mood: 'guarded',
      cameraFocus: 'peyton',
      text: 'I yank the sleeve against my chest a split-second before his elbow swings through empty air. Mom’s 1989 pressing stays whole. With my free hand, I snag the pink Tidewater Pawn slip straight out of his hoodie pocket before he can bury it.',
      options: [
        {
          id: 'jude_rewind_gentle',
          text: '"Hey—easy. You\'re shaking, Jude. Whatever $340 bought, you don\'t have to lie to me about it."',
          effects: {
            trustDelta: { jude: 4 },
            unlockJournal: 'journal_act1_pawn_secret',
          },
          nextNodeId: 'jude_rewind_gentle_reply',
        },
        {
          id: 'jude_rewind_fierce',
          text: '"An Ampeg B-15 pawned the night Mara vanished? Who did you owe $340 to, Jude?"',
          effects: {
            trustDelta: { jude: -2 },
            unlockJournal: 'journal_act1_pawn_secret',
          },
          nextNodeId: 'jude_rewind_fierce_reply',
        },
      ],
    },

    jude_rewind_gentle_reply: {
      id: 'jude_rewind_gentle_reply',
      speaker: 'jude',
      mood: 'vulnerable',
      cameraFocus: 'jude',
      text: 'Jude blinks hard—thrown by the intact record in my hands and the quiet in my voice. For the first time in four days, his jaw unclenches.',
      nextNodeId: 'jude_debt_confession',
    },

    jude_rewind_fierce_reply: {
      id: 'jude_rewind_fierce_reply',
      speaker: 'jude',
      mood: 'angry',
      cameraFocus: 'jude',
      text: 'Jude flinches like he just walked into a stage floodlight, eyes darting from the intact vinyl to the pawn slip. "How the hell did you—keep your voice down, okay? Your neighbor\'s porch light is on."',
      nextNodeId: 'jude_debt_confession',
    },

    jude_debt_confession: {
      id: 'jude_debt_confession',
      speaker: 'jude',
      mood: 'desperate',
      cameraFocus: 'jude',
      text: '"Tuesday night, right before Mara went to the pier, two of Julian Cross\'s debt runners boxed me in behind the lockup. Said I owed three-forty in back storage—pay by midnight or they seize the band\'s tapes and Mara\'s van." He drags a palm down his face. "So I pawned the Ampeg. Thought I was buying us a week."',
      nextNodeId: 'jude_debt_confession_2',
    },

    jude_debt_confession_2: {
      id: 'jude_debt_confession_2',
      speaker: 'jude',
      mood: 'vulnerable',
      text: '"Now Mara\'s gone anyway, my amp\'s sitting under fluorescent lights on Harbor Row, and if Cole finds out I\'m broke and compromised before soundcheck, he\'ll boot us off the bill."',
      nextNodeId: 'jude_major_choice',
    },

    jude_major_choice: {
      id: 'jude_major_choice',
      speaker: 'peyton',
      mood: 'guarded',
      cameraFocus: 'peyton',
      text: "The Comet's engine ticks as it cools. Cole's waiting at The Static Room with Julian Cross circling the bar—and whatever story we walk through that neon door with is the one we're stuck playing all night.",
      options: [
        {
          id: 'cover_for_jude',
          text: '"We tell Cole the amp blew a tube. Nobody owns you, Jude."',
          isMajorChoice: true,
          consequenceHint: "Protect Jude's pride and hide the pawn debt from Cole.",
          effects: {
            setFlag: {
              flag_act1_ready_to_drive: true,
              flag_act1_covered_jude: true,
              flag_act1_jude_stage: 'resolved',
            },
            trustDelta: { jude: 12, cole: -6 },
            recordMajorChoice: {
              choiceId: 'choice_act1_jude_debt',
              optionId: 'cover_for_jude',
              title: 'Covered for Jude',
              summary:
                'Peyton agreed to tell Cole the Ampeg blew a tube rather than expose Jude’s desperate pawn debt.',
            },
            unlockJournal: 'journal_act1_choice_cover',
            setObjective: 'Get in the 1963 Mercury Comet and drive to The Static Room.',
            playSfx: 'consequence_chime',
            showConsequence: "Jude trusts you to keep his secret—even if it costs you with Cole.",
          },
          nextNodeId: 'jude_outcome_cover',
        },
        {
          id: 'force_the_truth',
          text: '"No more secrets after Mara. Tell him why you needed the cash."',
          isMajorChoice: true,
          consequenceHint: 'Demand Jude come clean to Cole and Peyton before soundcheck.',
          effects: {
            setFlag: {
              flag_act1_ready_to_drive: true,
              flag_act1_forced_truth: true,
              flag_act1_jude_stage: 'resolved',
            },
            trustDelta: { jude: -6, cole: 8 },
            recordMajorChoice: {
              choiceId: 'choice_act1_jude_debt',
              optionId: 'force_the_truth',
              title: 'Forced the Truth',
              summary:
                'Peyton refused another cover story and insisted Jude tell Cole why he pawned his amp the night Mara vanished.',
            },
            unlockJournal: 'journal_act1_choice_truth',
            setObjective: 'Get in the 1963 Mercury Comet and drive to The Static Room.',
            playSfx: 'consequence_chime',
            showConsequence:
              'Jude hated the ultimatum, but Cole will hear the truth straight from him.',
          },
          nextNodeId: 'jude_outcome_truth',
        },
      ],
    },

    jude_outcome_cover: {
      id: 'jude_outcome_cover',
      speaker: 'jude',
      mood: 'warm',
      cameraFocus: 'jude',
      text: 'Jude blows out a ragged breath and taps his forehead against the Comet’s roof rail. "Thanks, Pey. Really. I’ll pay you back for all of it—and we’ll figure out what Cross did Tuesday night. Just... let’s get out of this driveway."',
      nextNodeId: null,
    },

    jude_outcome_truth: {
      id: 'jude_outcome_truth',
      speaker: 'jude',
      mood: 'angry',
      cameraFocus: 'jude',
      text: '"Fine. Have it your way, Vance—put me on trial in front of Cole right before downbeat." He slings his gig bag hard over one shoulder. "Drive. I\'ll say my piece at the club."',
      nextNodeId: null,
    },

    jude_post_cover: {
      id: 'jude_post_cover',
      speaker: 'jude',
      mood: 'guarded',
      text: '"Blew a power tube on the drive over, borrowed Cole\'s DI. Clean and simple. You just keep Julian Cross out of my face."',
      nextNodeId: null,
    },

    jude_post_truth: {
      id: 'jude_post_truth',
      speaker: 'jude',
      mood: 'guarded',
      text: '"I\'m not bolting. You asked for ugly honesty—you\'ll get it the second Cole unlocks the stage door."',
      nextNodeId: null,
    },

    // -------------------------------------------------------------------------
    // 12. act1_comet_drive — Exit to Act 2
    // -------------------------------------------------------------------------
    comet_drive_entry: {
      id: 'comet_drive_entry',
      speaker: 'peyton',
      mood: 'neutral',
      cameraFocus: 'wide',
      text: 'I slide across the cracked red vinyl, drop my guitar case onto the floorboards, and twist the brass key. The straight-six coughs once, catches, and settles into a low autumn rumble.',
      options: [
        {
          id: 'comet_drive_go',
          text: 'Head east down Highway 101 toward The Static Room.',
          effects: {
            setFlag: { act1_completed: true },
            playSfx: 'walkman_click',
            advanceToAct: 2,
          },
          nextNodeId: null,
        },
        {
          id: 'comet_drive_stay',
          text: 'Idle in the driveway a moment longer.',
          nextNodeId: null,
        },
      ],
    },
  },
};

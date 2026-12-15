import type { ActScript } from '../../types';

export const act1Script: ActScript = {
  act: 1,
  title: 'Side A: October Static',
  subtitle: "Peyton's Bedroom & Autumn Driveway",
  epigraph:
    'Every cassette remembers the thumb that stopped it—and every town like this keeps its ghosts on the B-side.',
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
      'The hood steel is still warm where the late October sun hit the clearcoat, even as the harbor wind turns sharp enough to smell like salt and burnt cedar.',
      'Birch leaves keep dropping onto the windshield wipers in slow amber ticks—nature trying to keep time at ninety-two beats per minute.',
      'From the porch roof down to the gravel, nothing in Gray Harbor moves until you make it. For sixteen days since Mara vanished, the whole town has felt like a needle stuck in the run-out groove.',
      "Behind your ribcage, Mom's old open-D tuning hums like copper wire pulled tight. If you breathe out slowly enough, the static between your temples almost sounds like music instead of warning.",
      'Five minutes of peace before you climb back into the noise. Five minutes where nobody leaves.',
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
      text: "Mom's Dual 1219 sits on the milk-crate shelf like an altar nobody dared unplug. Even the strobe dots on the platter edge still glow amber in the corner dusk.",
      options: [
        {
          id: 'turntable_opt_play',
          text: 'Drop the needle onto Elena’s 1989 7-inch ("Cedar & Gold").',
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
          id: 'turntable_opt_memory',
          text: 'Run your thumb across the walnut plinth and leave the needle parked.',
          condition: { notFlag: 'flag_act1_vinyl_shattered' },
          nextNodeId: 'turntable_memory_intact',
        },
        {
          id: 'turntable_opt_shattered_look',
          text: 'Kneel beside the shattered halves of "Cedar & Gold."',
          condition: { flag: 'flag_act1_vinyl_shattered' },
          nextNodeId: 'turntable_shattered_grief',
        },
        {
          id: 'turntable_opt_shattered_leave',
          text: 'Shut the dust cover. You cannot look at it right now.',
          condition: { flag: 'flag_act1_vinyl_shattered' },
          nextNodeId: null,
        },
      ],
    },

    turntable_play_intact: {
      id: 'turntable_play_intact',
      speaker: 'peyton',
      mood: 'warm',
      text: 'Two seconds of warm dust crackle, then that unhurried acoustic G chord blooms out of the speakers. Mom used to sit cross-legged right here with my tiny fingers pinned to the fretboard, swearing a callous was just armor you grew yourself.',
      nextNodeId: 'turntable_play_intact_2',
    },

    turntable_play_intact_2: {
      id: 'turntable_play_intact_2',
      speaker: 'peyton',
      mood: 'guarded',
      text: 'Only three hundred copies of this single ever left the pressing plant in Portland. Everyone else in Gray Harbor forgot Elena Mercer played guitar before she became a hospital chart. I kept the B-side clean.',
      nextNodeId: null,
    },

    turntable_memory_intact: {
      id: 'turntable_memory_intact',
      speaker: 'peyton',
      mood: 'neutral',
      text: 'You can still see the faint white ring where she set her mug of burnt French roast while transcribing chords off cassette. Back then, the worst thing that could happen was a worn stylus.',
      nextNodeId: null,
    },

    turntable_shattered_grief: {
      id: 'turntable_shattered_grief',
      speaker: 'peyton',
      mood: 'desperate',
      text: "The black vinyl split clean across the third verse—right where Mom laughs under her breath before the bridge. You can't glue a groove back together. The needle would just bleed out across the seam.",
      nextNodeId: 'turntable_shattered_grief_2',
    },

    turntable_shattered_grief_2: {
      id: 'turntable_shattered_grief_2',
      speaker: 'peyton',
      mood: 'vulnerable',
      text: "My temples give a sharp, metallic pinch—like a Walkman capstan straining against slack tape. If I rewind back to the driveway before Jude's elbow caught the sleeve... I don't have to leave her in pieces.",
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
      text: 'Charcoal dust blackens the plaster beside my headboard—tangled power lines, battered Strat headstocks, and five thick block letters I ground into the wall at sixteen: PEOPLE ALWAYS LEAVE.',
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
      text: "Mara hated that slogan. Every time she crashed on my floor after a terrible gig, she'd draw a tiny middle finger next to the E in LEAVE with eyeliner. Sixteen days since her teal van turned up locked at the north pier, and her eyeliner's still on my sink.",
      nextNodeId: null,
    },

    sketch_wall_inventory: {
      id: 'sketch_wall_inventory',
      speaker: 'peyton',
      mood: 'angry',
      text: "Mom went first, quiet as a tape running past the leader. Dad packed a suitcase for Chicago and started mailing guilt by certified check. Now Mara's gone, and Jude can't even look me in the eye without flinching. Maybe it isn't cynicism if the math keeps checking out.",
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
      text: "Mom's silver 1984 Sony Walkman rests on my desk blotter, hairline crack across the cassette window, chrome REW button worn down to dull brass. Even with no batteries in it, picking it up sends a cold copper hum straight behind my eyes.",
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
      text: "A sharp click—and for half a heartbeat the autumn wind outside my window inhales backward. Ever since the night Mara disappeared, whenever something breaks that shouldn't break, I can feel the whole world waiting on [R] like slack magnetic ribbon.",
      nextNodeId: 'walkman_warning',
    },

    walkman_label: {
      id: 'walkman_label',
      speaker: 'peyton',
      mood: 'vulnerable',
      text: "Mom's cursive in faded blue Sharpie: 'Peyton — nothing rewinds for free. Pull too hard and the oxide flakes off the tape.' I thought she meant my old Pearl Jam bootlegs. Lately I'm not so sure.",
      nextNodeId: 'walkman_warning',
    },

    walkman_warning: {
      id: 'walkman_warning',
      speaker: 'peyton',
      mood: 'neutral',
      text: "I slip the Walkman into my jacket pocket anyway. In Gray Harbor, you don't turn down a second take when the first one draws blood.",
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
      text: "A green plastic dairy crate overflowing with Pacific Northwest 7-inches—Static Choir, Glass Marigold, Harbor & Pine—plus sleeves held together with duct tape and safety pins.",
      nextNodeId: 'vinyl_crate_detail',
    },

    vinyl_crate_detail: {
      id: 'vinyl_crate_detail',
      speaker: 'peyton',
      mood: 'vulnerable',
      text: "Half of these have Mara's crooked ink stars scrawled in the corner: 'B-side clears the A-side by a mile, fight me —M.' Right at the front sits Mom's 'Cedar & Gold' sleeve, tucked beside my gig bag so I'd have something of hers in the car tonight.",
      nextNodeId: null,
    },

    // -------------------------------------------------------------------------
    // 5. act1_voicemail_phone — Three Unread Voicemails from Dad in Chicago
    // -------------------------------------------------------------------------
    voicemail_entry: {
      id: 'voicemail_entry',
      speaker: 'peyton',
      mood: 'angry',
      cameraFocus: 'hotspot',
      text: 'The red LED on the answering machine blinks three times, pauses, blinks three times. Chicago area code. My stomach tightens before I even touch play.',
      options: [
        {
          id: 'voicemail_opt_listen',
          text: 'Hit PLAY. Hear what Richard Vance has to say from eight hundred miles away.',
          effects: { playSfx: 'ink_click' },
          nextNodeId: 'voicemail_play_msg',
        },
        {
          id: 'voicemail_opt_skip',
          text: 'Hold ERASE for half a second—then pull your finger back.',
          nextNodeId: 'voicemail_skip_msg',
        },
      ],
    },

    voicemail_play_msg: {
      id: 'voicemail_play_msg',
      speaker: 'narrator',
      speakerLabel: 'Voicemail — Richard Vance (Chicago)',
      mood: 'neutral',
      text: '"Peyton, hey. It\'s Dad. Look, the realtor in Gray Harbor called my office about the lease notice, and I—I know we haven\'t talked since August, but if you\'d just let me wire the deposit for a studio near Evanston, you wouldn\'t have to stay in that damp house alone..."',
      nextNodeId: 'voicemail_peyton_react',
    },

    voicemail_peyton_react: {
      id: 'voicemail_peyton_react',
      speaker: 'peyton',
      mood: 'angry',
      text: "Notice how he calls it 'that damp house,' like Mom didn't spend twelve winters painting the baseboards marigold yellow. He thinks abandonment is a real estate problem you fix with a cashier's check.",
      nextNodeId: null,
    },

    voicemail_skip_msg: {
      id: 'voicemail_skip_msg',
      speaker: 'peyton',
      mood: 'guarded',
      text: "I leave the red light blinking. If I erase it, the quiet in this room gets too loud; if I answer, I'll only say something we can't splice out later.",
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
      text: "Silvering's peeling along the bottom of the closet mirror. A girl with dark-ringed eyes, chipped black polish, and a faded red flannel stares back like she's already spoiling for a fight.",
      nextNodeId: 'closet_mirror_jacket',
    },

    closet_mirror_jacket: {
      id: 'closet_mirror_jacket',
      speaker: 'peyton',
      mood: 'warm',
      text: "Hanging beside it is Mom's 1988 moto jacket—heavy cowhide, frayed crimson lining, safety pins holding a faded CBGB patch over the pocket. When I zip it up, my shoulders sit an inch higher. Armor doesn't fix anything, sure. Still keeps the wind out.",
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
      text: "Masking-taped above my amp stack: a neon-pink Xerox flyer for tonight's 9 PM Open Mic & Showcase at The Static Room. Sloane scrawled a postscript across the bottom in red felt-tip.",
      nextNodeId: 'gig_flyer_note',
    },

    gig_flyer_note: {
      id: 'gig_flyer_note',
      speaker: 'peyton',
      mood: 'angry',
      text: "'P — Julian Cross is hanging around Cole's office tonight with a buyout offer for the club AND the 91.7 tape vault. Don't bail on soundcheck. —S.' Great. A vulture in a tailored wool coat waiting to buy the only room in town that still smells like honest feedback.",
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
      text: "Jude's battered denim jacket is still slung over my desk chair, crooked Replacements patch fraying at the shoulder. When I brush past it, it smells like clove cigarettes, rain off the Sound, and copper bass strings.",
      nextNodeId: 'jude_jacket_2',
    },

    jude_jacket_2: {
      id: 'jude_jacket_2',
      speaker: 'peyton',
      mood: 'guarded',
      text: "He dropped it here at two in the morning the night Mara's van went missing, knuckles split open, refusing to tell me who he swung at. Four days of radio silence later, he shows up leaning on my car like nothing bled.",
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
      text: 'The tin mailbox hinge shrieks like bad feedback. Inside, wedged under a stack of hardware-store circulars, sits an envelope stamped in ugly red ink: FINAL NOTICE — DELINQUENT RENT / 14 DAYS TO VACATE.',
      nextNodeId: 'mailbox_pawn_corner',
    },

    mailbox_pawn_corner: {
      id: 'mailbox_pawn_corner',
      speaker: 'peyton',
      mood: 'angry',
      text: "Wait—tucked behind the notice is a torn window-envelope from Tidewater Pawn & Music down on Harbor Row, half-crumpled and shoved in by mistake. Somebody around here has been pawning gear and hiding the paper trail.",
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
      text: 'I hop up onto the warm red steel of the Comet hood, pull my sketchbook across my knees, and let the charcoal catch the chrome grille and the amber birch trees behind it.',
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
      text: "Jude pushes off the Comet's chrome bumper, hands jammed deep in his hoodie pockets, dark curls damp from harbor mist. \"Look—before you start swinging, Peyton, I made it before seven. We're still playing tonight.\"",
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
      text: '"You think I\'m not tearing my own head off over Mara?" His voice cracks harder than he meant. "Everybody in Gray Harbor thinks I know what happened on that pier just because I was the last one seen near her van!"',
      nextNodeId: 'jude_arg_escalate',
    },

    jude_arg_rig: {
      id: 'jude_arg_rig',
      speaker: 'jude',
      mood: 'guarded',
      text: '"I\'ll borrow Cole\'s backup head at the club—it\'s fine." He won\'t meet my eyes, rubbing the healed split across his right knuckles. "Can we not do an interrogation in your driveway? My gear\'s my problem."',
      nextNodeId: 'jude_arg_escalate',
    },

    jude_arg_escalate: {
      id: 'jude_arg_escalate',
      speaker: 'peyton',
      mood: 'angry',
      text: '"Stop making it look like a getaway, then! Every time someone in this town gets cornered, they pack a bag or vanish—and you left your jacket on my chair like an alibi!" I shift the gig bag and Mom\'s 7-inch crate against my hip to block the door.',
      nextNodeId: 'jude_arg_peak',
    },

    jude_arg_peak: {
      id: 'jude_arg_peak',
      speaker: 'jude',
      mood: 'desperate',
      text: '"I\'m not running, Peyton, just let me—" Jude steps past the fender to grab his bass case, misjudges the space, and his elbow slams straight toward the record sleeve tucked under my arm—',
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
      text: "The cardboard sleeve slips free and strikes the driveway edge-first. A sickening, brittle crack snaps through the autumn air. Black fragments of Elena's 1989 single scatter across the gravel beside a crumpled pink receipt that fluttered out of Jude's cuff: TIDEWATER PAWN & MUSIC — AMPEG B-15N PORTAFLEX — $340.00.",
      nextNodeId: 'jude_after_shatter',
    },

    jude_after_shatter: {
      id: 'jude_after_shatter',
      speaker: 'peyton',
      mood: 'desperate',
      cameraFocus: 'peyton',
      text: "My throat locks shut. Thirty-seven years intact, and now Mom's voice is lying in black splinters by a tire iron. Behind my eyes, the Walkman-capstan ache flares white-hot—screaming that one press of [R] Rewind could pull those two seconds back.",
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
      text: '"Peyton... God, I\'m sorry. I didn\'t mean to break your mom\'s record, I swear." His shoulders fold inward as he stares at the Tidewater Pawn slip in your fist. "Give me the ticket back. Please. If Cole finds out I don\'t have my rig—"',
      nextNodeId: 'jude_debt_confession',
    },

    jude_rewind_caught: {
      id: 'jude_rewind_caught',
      speaker: 'peyton',
      mood: 'guarded',
      cameraFocus: 'peyton',
      text: 'I whip the sleeve back against my chest a split-second before his elbow swings through empty air. Mom’s 1989 pressing stays whole. With my free hand, I pluck the pink Tidewater Pawn slip straight out of his hoodie pocket before he can jam it deeper.',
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
      text: 'Jude blinks hard, thrown off balance by the record still safe in my hands and the quiet in my voice. For the first time in four days, his jaw unclenches.',
      nextNodeId: 'jude_debt_confession',
    },

    jude_rewind_fierce_reply: {
      id: 'jude_rewind_fierce_reply',
      speaker: 'jude',
      mood: 'angry',
      cameraFocus: 'jude',
      text: 'Jude flinches like I caught him under a spotlight, staring from the intact vinyl to the pawn receipt. "How the hell did you—look, keep your voice down, okay? Your neighbor\'s porch light is on."',
      nextNodeId: 'jude_debt_confession',
    },

    jude_debt_confession: {
      id: 'jude_debt_confession',
      speaker: 'jude',
      mood: 'desperate',
      cameraFocus: 'jude',
      text: '"Tuesday night, right before Mara went to the pier, two of Julian Cross\'s debt runners boxed me in behind the lockup. They said I owed three-forty in back storage fees—and if I didn\'t pay by midnight, they\'d seize the band\'s tapes and Mara\'s van." He drags a hand over his face. "So I pawned the Ampeg. I thought I\'d buy us time."',
      nextNodeId: 'jude_debt_confession_2',
    },

    jude_debt_confession_2: {
      id: 'jude_debt_confession_2',
      speaker: 'jude',
      mood: 'vulnerable',
      text: '"Now Mara\'s gone anyway, my amp\'s sitting under fluorescent lights on Harbor Row, and if Cole hears I\'m broke and compromised before tonight\'s showcase, he\'ll kick me off the bill—or cut the set entirely."',
      nextNodeId: 'jude_major_choice',
    },

    jude_major_choice: {
      id: 'jude_major_choice',
      speaker: 'peyton',
      mood: 'guarded',
      cameraFocus: 'peyton',
      text: "The Mercury Comet ticks softly as it cools. Cole's waiting at The Static Room with Julian Cross circling the bar—and whatever story we walk through that neon door with is the one we're stuck playing all night.",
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
      text: 'Jude lets out a long, ragged breath and taps his forehead lightly against the Comet’s roof rail. "Thanks, Pey. Really. I’ll pay you back for everything—and we’ll find out what Cross had to do with Tuesday night. Just... let’s get out of this driveway."',
      nextNodeId: null,
    },

    jude_outcome_truth: {
      id: 'jude_outcome_truth',
      speaker: 'jude',
      mood: 'angry',
      cameraFocus: 'jude',
      text: '"Fine. Have it your way, Vance—put me on trial in front of Cole right before we go on." He slings his gig bag hard over one shoulder, jaw tight. "Just drive. I\'ll say my piece when we get to the club."',
      nextNodeId: null,
    },

    jude_post_cover: {
      id: 'jude_post_cover',
      speaker: 'jude',
      mood: 'guarded',
      text: '"Blew a power tube on the drive over, borrowed Cole\'s DI box. Simple. You just worry about keeping Julian Cross out of our faces."',
      nextNodeId: null,
    },

    jude_post_truth: {
      id: 'jude_post_truth',
      speaker: 'jude',
      mood: 'guarded',
      text: '"I\'m not bolting. You asked for ugly honesty—you\'re getting it as soon as Cole unlocks the stage door."',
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
      text: 'I slide across the cracked red vinyl seat of the Comet, drop my guitar case onto the floorboards, and turn the brass ignition key. The straight-six coughs once, catches, and settles into a low autumn rumble.',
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

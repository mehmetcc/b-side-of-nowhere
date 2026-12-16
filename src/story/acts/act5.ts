import type { ActScript } from '../../types';

export const act5Script: ActScript = {
  act: 5,
  title: "People Always Leave (Unless They Don't)",
  subtitle: 'Memory Corridor → Storm-Torn Rooftop of The Static Room',
  epigraph:
    '"Side A is the life they expect you to play clean. Side B is every crooked chord you kept alive in the dark." — Elena Mercer, liner notes, 1989',
  initialObjective:
    "Walk the ink-and-vinyl memory corridor, speak with Elena at her sunlit turntable, and cross the neon threshold to The Static Room rooftop.",
  defaultTrack: 'people_always_leave',
  endingNodes: {
    play_the_b_side: 'act5_end_play_b_side',
    rewind_to_october: 'act5_end_rewind_october',
    burn_the_highway: 'act5_end_burn_highway',
    static_forever: 'act5_end_static_forever',
  },

  hotspots: {
    act5_monolith_1: {
      id: 'act5_monolith_1',
      label: 'Memory I: The Mercury Comet',
      action: 'LOOK',
      dialogueStartNodeId: 'act5_m1_start',
    },
    act5_monolith_2: {
      id: 'act5_monolith_2',
      label: 'Memory II: Feedback at The Static Room',
      action: 'LOOK',
      dialogueStartNodeId: 'act5_m2_start',
    },
    act5_monolith_3: {
      id: 'act5_monolith_3',
      label: 'Memory III: Rain on Pinehaven Pier',
      action: 'LOOK',
      dialogueStartNodeId: 'act5_m3_start',
    },
    act5_monolith_4: {
      id: 'act5_monolith_4',
      label: 'Memory IV: Red Safelight & The Deal',
      action: 'LOOK',
      dialogueStartNodeId: 'act5_m4_start',
    },
    act5_elena_turntable: {
      id: 'act5_elena_turntable',
      label: "Elena's Sunlit Turntable",
      action: 'TALK',
      dialogueStartNodeId: 'act5_elena_start',
    },
    act5_rooftop_threshold: {
      id: 'act5_rooftop_threshold',
      label: 'Neon Threshold to the Storm Rooftop',
      action: 'USE',
      dialogueStartNodeId: 'act5_threshold_start',
      oneShotFlag: 'flag_act5_on_rooftop',
    },
    act5_rooftop_calm: {
      id: 'act5_rooftop_calm',
      label: 'Parapet Overlooking Pinehaven',
      action: 'SIT',
      dialogueStartNodeId: 'act5_rooftop_calm_node',
      condition: { flag: 'flag_act5_on_rooftop' },
      isMomentOfCalm: true,
      momentOfCalmId: 'calm_act5_rooftop',
    },
    act5_cole_rooftop: {
      id: 'act5_cole_rooftop',
      label: 'Cole by the Rooftop Amp Rig',
      action: 'TALK',
      dialogueStartNodeId: 'act5_cole_start',
      condition: { flag: 'flag_act5_on_rooftop' },
    },
    act5_sloane_rooftop: {
      id: 'act5_sloane_rooftop',
      label: 'Sloane at the FM Repeater',
      action: 'TALK',
      dialogueStartNodeId: 'act5_sloane_start',
      condition: { flag: 'flag_act5_on_rooftop' },
    },
    act5_mara_echo: {
      id: 'act5_mara_echo',
      label: 'Feedback Echo in the Guitar Amp',
      action: 'LISTEN',
      dialogueStartNodeId: 'act5_mara_start',
      condition: { flag: 'flag_act5_on_rooftop' },
    },
    act5_jude_rooftop: {
      id: 'act5_jude_rooftop',
      label: 'Jude Beneath the Neon Sign',
      action: 'TALK',
      dialogueStartNodeId: 'act5_jude_start',
      condition: { flag: 'flag_act5_on_rooftop' },
    },
  },

  dialogues: {
    // =========================================================================
    // MONOLITH I — ACT 1: THE MERCURY COMET
    // =========================================================================
    act5_m1_start: {
      id: 'act5_m1_start',
      speaker: 'narrator',
      mood: 'ghostly',
      cameraFocus: 'hotspot',
      text: 'A slab of black vinyl and Sharpie cross-hatching rises out of the floor like a headstone. Embedded in its face, the chrome grille of Elena’s red 1963 Mercury Comet catches amber October light, humming with autumn dust.',
      autoEffects: {
        playSfx: 'walkman_click',
      },
      options: [
        {
          id: 'act5_m1_opt_cover',
          text: 'Press your palm against the groove where you covered for Jude.',
          condition: {
            choiceEquals: {
              choiceId: 'choice_act1_jude_debt',
              value: 'cover_for_jude',
            },
          },
          nextNodeId: 'act5_m1_cover',
        },
        {
          id: 'act5_m1_opt_truth',
          text: 'Press your palm against the groove where you forced the truth.',
          condition: {
            choiceEquals: {
              choiceId: 'choice_act1_jude_debt',
              value: 'force_the_truth',
            },
          },
          nextNodeId: 'act5_m1_truth',
        },
      ],
      nextNodeId: 'act5_m1_fallback',
    },
    act5_m1_cover: {
      id: 'act5_m1_cover',
      speaker: 'jude',
      speakerLabel: 'Memory — Jude',
      mood: 'vulnerable',
      cameraFocus: 'hotspot',
      text: '"You told Cole the Ampeg blew a power tube in your driveway so nobody would dig into the pawn ticket. Nobody ever covers for me without wanting a piece back later, Peyton."',
      nextNodeId: 'act5_m1_close',
    },
    act5_m1_truth: {
      id: 'act5_m1_truth',
      speaker: 'jude',
      speakerLabel: 'Memory — Jude',
      mood: 'guarded',
      cameraFocus: 'hotspot',
      text: '"You stood by that rusted Comet and told me straight: no more hiding pawn tickets in the dash. It stung like battery acid, Peyton—but at least we weren’t pretending anymore."',
      nextNodeId: 'act5_m1_close',
    },
    act5_m1_fallback: {
      id: 'act5_m1_fallback',
      speaker: 'peyton',
      mood: 'vulnerable',
      cameraFocus: 'hotspot',
      text: 'The Comet’s cracked tail-light glows through the ink. Two kids in flannel and combat boots trying to outrun whatever broke in Pinehaven before it caught up to the bumper.',
      nextNodeId: 'act5_m1_close',
    },
    act5_m1_close: {
      id: 'act5_m1_close',
      speaker: 'peyton',
      mood: 'neutral',
      cameraFocus: 'peyton',
      text: 'I pull my hand back, my knuckles smudged with charcoal. Every mile starts in a parking lot where you decide whether to protect someone’s pride or save their neck.',
      autoEffects: {
        setFlag: { flag_act5_m1_seen: true },
      },
      nextNodeId: null,
    },

    // =========================================================================
    // MONOLITH II — ACT 2: FEEDBACK AT THE STATIC ROOM
    // =========================================================================
    act5_m2_start: {
      id: 'act5_m2_start',
      speaker: 'narrator',
      mood: 'ghostly',
      cameraFocus: 'hotspot',
      text: 'Neon tubing—bruised magenta and electric cyan—buzzes inside the second monolith. A bent mic stand cuts diagonally through the wax, still vibrating with Sloane’s stage monitors.',
      autoEffects: {
        playSfx: 'amp_spark',
      },
      options: [
        {
          id: 'act5_m2_opt_expose',
          text: 'Lean into the memory of tearing Julian’s name open over the PA.',
          condition: {
            choiceEquals: {
              choiceId: 'choice_act2_open_mic',
              value: 'expose_julian_live',
            },
          },
          nextNodeId: 'act5_m2_expose',
        },
        {
          id: 'act5_m2_opt_protect',
          text: 'Lean into the memory of swallowing the feedback to protect the club.',
          condition: {
            choiceEquals: {
              choiceId: 'choice_act2_open_mic',
              value: 'protect_the_club',
            },
          },
          nextNodeId: 'act5_m2_protect',
        },
      ],
      nextNodeId: 'act5_m2_fallback',
    },
    act5_m2_expose: {
      id: 'act5_m2_expose',
      speaker: 'sloane',
      speakerLabel: 'Memory — Sloane',
      mood: 'angry',
      cameraFocus: 'hotspot',
      text: '"You called Julian out on a hot mic in front of fifty townies and two A&R vultures. Half the room thought you were crazy; the rest of us finally remembered why punk exists."',
      nextNodeId: 'act5_m2_close',
    },
    act5_m2_protect: {
      id: 'act5_m2_protect',
      speaker: 'sloane',
      speakerLabel: 'Memory — Sloane',
      mood: 'guarded',
      cameraFocus: 'hotspot',
      text: '"You bit your lip, turned the gain down, and kept The Static Room’s doors open one more night. I saw what it cost you to hold that scream behind your teeth, Vance."',
      nextNodeId: 'act5_m2_close',
    },
    act5_m2_fallback: {
      id: 'act5_m2_fallback',
      speaker: 'peyton',
      mood: 'neutral',
      cameraFocus: 'hotspot',
      text: 'The Static Room’s old tube amp smells like ozone and spilled cheap beer. Even through glass and memory, the floorboards still tremble when the snare hits.',
      nextNodeId: 'act5_m2_close',
    },
    act5_m2_close: {
      id: 'act5_m2_close',
      speaker: 'peyton',
      mood: 'warm',
      cameraFocus: 'peyton',
      text: 'A stage is just a confession booth with worse lighting. You either burn the curtain down or hold the roof up for the people inside.',
      autoEffects: {
        setFlag: { flag_act5_m2_seen: true },
      },
      nextNodeId: null,
    },

    // =========================================================================
    // MONOLITH III — ACT 3: RAIN ON PINEHAVEN PIER
    // =========================================================================
    act5_m3_start: {
      id: 'act5_m3_start',
      speaker: 'narrator',
      mood: 'ghostly',
      cameraFocus: 'hotspot',
      text: 'Cold saltwater beads down the third monolith. Inside the dark resin, a lighthouse beam sweeps across Mara’s empty van, and two silhouettes stand soaked at the splintered edge of Pinehaven Pier.',
      autoEffects: {
        playSfx: 'page_turn',
      },
      options: [
        {
          id: 'act5_m3_opt_run',
          text: 'Remember the promise to run away together when the coast cleared.',
          condition: {
            choiceEquals: {
              choiceId: 'choice_act3_jude_promise',
              value: 'run_away_together',
            },
          },
          nextNodeId: 'act5_m3_run',
        },
        {
          id: 'act5_m3_opt_alone',
          text: 'Remember swearing you would finish this alone.',
          condition: {
            choiceEquals: {
              choiceId: 'choice_act3_jude_promise',
              value: 'finish_this_alone',
            },
          },
          nextNodeId: 'act5_m3_alone',
        },
      ],
      nextNodeId: 'act5_m3_fallback',
    },
    act5_m3_run: {
      id: 'act5_m3_run',
      speaker: 'jude',
      speakerLabel: 'Memory — Jude',
      mood: 'warm',
      cameraFocus: 'hotspot',
      text: '"You said: \'Just survive tonight, and we’ll point the Comet south until the radio only plays Spanish stations and ocean.\' You meant it, Peyton. I heard it in your teeth chattering."',
      nextNodeId: 'act5_m3_close',
    },
    act5_m3_alone: {
      id: 'act5_m3_alone',
      speaker: 'jude',
      speakerLabel: 'Memory — Jude',
      mood: 'vulnerable',
      cameraFocus: 'hotspot',
      text: '"You pulled your jacket shut and said nobody else gets dragged into your wreckage. As if I wasn’t already standing waist-deep in the tide with you."',
      nextNodeId: 'act5_m3_close',
    },
    act5_m3_fallback: {
      id: 'act5_m3_fallback',
      speaker: 'peyton',
      mood: 'vulnerable',
      cameraFocus: 'hotspot',
      text: 'Rain hits the pier planks in the memory like snare brushes. Mara’s turquoise scarf is still tied to the van mirror, snapping in a wind that hasn’t stopped since Tuesday.',
      nextNodeId: 'act5_m3_close',
    },
    act5_m3_close: {
      id: 'act5_m3_close',
      speaker: 'peyton',
      mood: 'vulnerable',
      cameraFocus: 'peyton',
      text: 'I used to sketch "People always leave" in every margin because if you write the ending first, nobody can surprise you. Turns out that’s just another way of bolting the door from the inside.',
      autoEffects: {
        setFlag: { flag_act5_m3_seen: true },
      },
      nextNodeId: null,
    },

    // =========================================================================
    // MONOLITH IV — ACT 4: RED SAFELIGHT & THE DEAL
    // =========================================================================
    act5_m4_start: {
      id: 'act5_m4_start',
      speaker: 'narrator',
      mood: 'ghostly',
      cameraFocus: 'hotspot',
      text: 'Crimson safelight bleeds from the fourth monolith. Spliced magnetic tape hangs like spiderwebbing across a broadcast console, where Elena’s master reel spun beneath Julian’s manicured hand.',
      autoEffects: {
        playSfx: 'tape_splice',
      },
      options: [
        {
          id: 'act5_m4_opt_broadcast',
          text: 'Trace the splice where you chose to broadcast the B-Side.',
          condition: {
            choiceEquals: {
              choiceId: 'choice_act4_broadcast_deal',
              value: 'broadcast_side_b',
            },
          },
          nextNodeId: 'act5_m4_broadcast',
        },
        {
          id: 'act5_m4_opt_bargain',
          text: 'Trace the ink line where you took the devil’s bargain.',
          condition: {
            choiceEquals: {
              choiceId: 'choice_act4_broadcast_deal',
              value: 'take_devils_bargain',
            },
          },
          nextNodeId: 'act5_m4_bargain',
        },
      ],
      nextNodeId: 'act5_m4_fallback',
    },
    act5_m4_broadcast: {
      id: 'act5_m4_broadcast',
      speaker: 'julian',
      speakerLabel: 'Memory — Julian',
      mood: 'angry',
      cameraFocus: 'hotspot',
      text: '"You slammed the faders up and told me my syndicate could choke on dead air. Idealism looks gorgeous in a darkroom, Peyton—right until the tower burns."',
      nextNodeId: 'act5_m4_close',
    },
    act5_m4_bargain: {
      id: 'act5_m4_bargain',
      speaker: 'julian',
      speakerLabel: 'Memory — Julian',
      mood: 'neutral',
      cameraFocus: 'hotspot',
      text: '"You signed on the dotted line to keep the frequency licensed and your friends out of cuffs. Smart girls learn fast that every clean master has a price tag."',
      nextNodeId: 'act5_m4_close',
    },
    act5_m4_fallback: {
      id: 'act5_m4_fallback',
      speaker: 'peyton',
      mood: 'guarded',
      cameraFocus: 'hotspot',
      text: 'Silver razor blade, splicing block, crimson shadows on the wall. Julian thought a song was real estate—something you fence off and collect rent on forever.',
      nextNodeId: 'act5_m4_close',
    },
    act5_m4_close: {
      id: 'act5_m4_close',
      speaker: 'peyton',
      mood: 'neutral',
      cameraFocus: 'peyton',
      text: 'Four walls of memory, four forks in the tape. And at the end of the corridor, the only light that isn’t neon or crimson.',
      autoEffects: {
        setFlag: { flag_act5_m4_seen: true },
      },
      nextNodeId: null,
    },

    // =========================================================================
    // ELENA'S SUNLIT TURNTABLE
    // =========================================================================
    act5_elena_start: {
      id: 'act5_elena_start',
      speaker: 'narrator',
      mood: 'warm',
      cameraFocus: 'elena',
      text: 'At the heart of the corridor, the ink walls part around an impossible square of late-afternoon sun. Dust motes hang above an oak milk crate ringed with old coffee stains and a walnut turntable spinning a test pressing marked with a grease-pencil X.',
      autoEffects: {
        playTrack: 'moms_vinyl',
        playSfx: 'page_turn',
      },
      nextNodeId: 'act5_elena_detail',
    },
    act5_elena_detail: {
      id: 'act5_elena_detail',
      speaker: 'narrator',
      mood: 'warm',
      cameraFocus: 'elena',
      text: 'Elena Mercer stands beside the plinth in her faded denim work shirt, sleeves rolled past calloused forearms, a worn tortoiseshell pick tucked behind one ear. No halo, no angel choir—just the faint smell of cedar guitar polish, burnt diner coffee, and warm vacuum tubes.',
      nextNodeId: 'act5_elena_greet',
    },
    act5_elena_greet: {
      id: 'act5_elena_greet',
      speaker: 'elena',
      mood: 'warm',
      cameraFocus: 'elena',
      text: 'She nudges the tonearm cue lever with one chipped fingernail, squinting at the cartridge hum before looking up with that crooked, half-amused grin. "Hey, kiddo. Still wearing boots two sizes too stubborn for this weather, still carrying my bruised Walkman like a shield."',
      options: [
        {
          id: 'act5_elena_opt_miss',
          text: '"Mom... I’ve been rewinding all night just to keep everyone from slipping away."',
          nextNodeId: 'act5_elena_branch_miss',
        },
        {
          id: 'act5_elena_opt_song',
          text: '"Why did you hide the B-Side inside a cassette shell? Why couldn’t you just stay?"',
          nextNodeId: 'act5_elena_branch_song',
        },
        {
          id: 'act5_elena_opt_guitar',
          text: '"You left that bridge half-written in open D. Did you really think I’d figure out the turnaround alone?"',
          nextNodeId: 'act5_elena_branch_guitar',
        },
      ],
    },
    act5_elena_branch_miss: {
      id: 'act5_elena_branch_miss',
      speaker: 'elena',
      mood: 'vulnerable',
      cameraFocus: 'elena',
      text: 'Her grin drops, replaced by a flash of fiercely ordinary worry as her eyes drop to my Walkman-bruised thumb. "Oh, Peyton. I hated leaving you alone with those marigold baseboards and a silent hallway."',
      nextNodeId: 'act5_elena_branch_miss_2',
    },
    act5_elena_branch_miss_2: {
      id: 'act5_elena_branch_miss_2',
      speaker: 'elena',
      mood: 'warm',
      cameraFocus: 'elena',
      text: '"Remember when you were seven and used to press your ear straight against my Twin Reverb grille cloth just to feel the bass rattle your teeth? You’re still doing that—trying to hold a chord in your ribs so the room won’t go quiet when the tubes cool down."',
      nextNodeId: 'act5_elena_unspoken',
    },
    act5_elena_branch_song: {
      id: 'act5_elena_branch_song',
      speaker: 'elena',
      mood: 'vulnerable',
      cameraFocus: 'elena',
      text: '"God, Peyton—if I could’ve stayed by sheer stubbornness, I’d have chewed through the hospital drywall." She exhales through her nose, rubbing the scarred knuckle of her fretting hand where the arthritis first stole her barre chords.',
      nextNodeId: 'act5_elena_branch_song_2',
    },
    act5_elena_branch_song_2: {
      id: 'act5_elena_branch_song_2',
      speaker: 'elena',
      mood: 'guarded',
      cameraFocus: 'elena',
      text: '"Julian Cross wanted to sand the edges off my twelve-string and sell a polite A-Side ghost. I shoved the raw tape in that cassette shell because Mara had good ears—and because I knew my daughter hated neat endings as much as I did."',
      nextNodeId: 'act5_elena_unspoken',
    },
    act5_elena_branch_guitar: {
      id: 'act5_elena_branch_guitar',
      speaker: 'elena',
      mood: 'warm',
      cameraFocus: 'elena',
      text: 'Elena lets out a dry, raspy laugh that cracks right in the middle. "Caught me. I tried scribbling that turnaround six different ways on the back of pharmacy receipts and diner placemats, and threw every single one in the sink."',
      nextNodeId: 'act5_elena_branch_guitar_2',
    },
    act5_elena_branch_guitar_2: {
      id: 'act5_elena_branch_guitar_2',
      speaker: 'elena',
      mood: 'vulnerable',
      cameraFocus: 'elena',
      text: '"Every bar I wrote sounded like a goodbye note instead of a song. Half the chords didn’t want my Telecaster anymore anyway—they wanted your dirty fuzz pedal and a room too loud to hear yourself cry in."',
      nextNodeId: 'act5_elena_unspoken',
    },
    act5_elena_unspoken: {
      id: 'act5_elena_unspoken',
      speaker: 'elena',
      mood: 'vulnerable',
      cameraFocus: 'elena',
      text: 'She perches on the edge of the oak milk crate, leaning forward with her forearms on her faded jeans, suddenly looking less like a photograph and more like the mom who used to swear at broken G-strings in the kitchen.',
      nextNodeId: 'act5_elena_truth',
    },
    act5_elena_truth: {
      id: 'act5_elena_truth',
      speaker: 'elena',
      mood: 'warm',
      cameraFocus: 'elena',
      text: '"You know what made me maddest at the end, Pey? Not the doctors. Not even Julian stealing my publishing. It was leaving you a half-tuned rig, an unfinished bridge, and an empty passenger seat in that stupid red Comet."',
      nextNodeId: 'act5_elena_truth_2',
    },
    act5_elena_truth_2: {
      id: 'act5_elena_truth_2',
      speaker: 'elena',
      mood: 'warm',
      cameraFocus: 'elena',
      text: '"Listen to me—don’t freeze the clock in October just to keep me company. You keep someone alive when you plug in, blow the cobwebs out of the speaker cone, and play the next bar crooked, loud, and entirely yours."',
      nextNodeId: 'act5_elena_gift',
    },
    act5_elena_gift: {
      id: 'act5_elena_gift',
      speaker: 'peyton',
      mood: 'vulnerable',
      cameraFocus: 'peyton',
      text: 'She reaches across the spinning walnut turntable, tucks a stray lock of blonde hair behind my ear, and presses the worn tortoiseshell pick from her shirt pocket straight into my palm. Her fingers feel warm, calloused, and real—and for the first time all autumn, my chest actually unclenches.',
      autoEffects: {
        setFlag: { flag_act5_elena_visited: true },
        unlockVinyl: 'people_always_leave',
        unlockSketch: 'sketch_memory_corridor',
        unlockJournal: 'journal_act5_memory_walk',
        playTrack: 'people_always_leave',
        playSfx: 'consequence_chime',
        trustDelta: { elena: 10 },
        showConsequence:
          'Elena’s sunlight lingers in your ribs. Vinyl unlocked: "People Always Leave."',
        setObjective:
          'Cross the neon threshold ahead and climb onto The Static Room rooftop.',
      },
      nextNodeId: 'act5_elena_farewell',
    },
    act5_elena_farewell: {
      id: 'act5_elena_farewell',
      speaker: 'elena',
      mood: 'warm',
      cameraFocus: 'elena',
      text: '"Go on up to the roof, Peyton. Your friends are holding the antenna in the rain for you—and tell Cole if he lets my daughter’s amp drop below ten, I’m haunting his bar tabs forever."',
      nextNodeId: null,
    },

    // =========================================================================
    // NEON THRESHOLD TO THE STORM ROOFTOP
    // =========================================================================
    act5_threshold_start: {
      id: 'act5_threshold_start',
      speaker: 'narrator',
      mood: 'desperate',
      cameraFocus: 'hotspot',
      text: 'A steel fire door buzzes with a cracked pink neon frame. Beyond the weatherstripping, thunder rattles the latch and salt wind screams off Pinehaven Harbor.',
      options: [
        {
          id: 'act5_thresh_enter_visited',
          text: 'Push open the steel door into the storm.',
          condition: { flag: 'flag_act5_elena_visited' },
          nextNodeId: 'act5_threshold_enter',
        },
        {
          id: 'act5_thresh_enter_early',
          text: 'Shoulder the door open onto the rooftop now.',
          condition: { notFlag: 'flag_act5_elena_visited' },
          nextNodeId: 'act5_threshold_enter',
        },
        {
          id: 'act5_thresh_wait',
          text: "Wait—I'm not leaving without talking to Mom at the turntable first.",
          condition: { notFlag: 'flag_act5_elena_visited' },
          nextNodeId: null,
        },
      ],
    },
    act5_threshold_enter: {
      id: 'act5_threshold_enter',
      speaker: 'peyton',
      mood: 'desperate',
      cameraFocus: 'wide',
      text: 'I shove the crash bar. Rain hits my face like cold gravel, and the whole world opens up—tar-paper roof, jagged lightning over the sound, and The Static Room’s rooftop sign sputtering violet against the gale.',
      autoEffects: {
        setFlag: { flag_act5_on_rooftop: true },
        unlockSketch: 'sketch_rooftop_storm',
        playSfx: 'lightning_crack',
        setObjective:
          'Check on Cole, Sloane, and the feedback in the amp—then join Jude beneath the rooftop neon sign.',
      },
      nextNodeId: null,
    },

    // =========================================================================
    // MOMENT OF CALM HOTSPOT DIALOGUE FALLBACK
    // =========================================================================
    act5_rooftop_calm_node: {
      id: 'act5_rooftop_calm_node',
      speaker: 'peyton',
      mood: 'warm',
      cameraFocus: 'wide',
      text: 'I sit on the wet concrete parapet above Pinehaven, letting the wind whip my hair across my eyes while the whole coastal storm holds its breath for thirty seconds.',
      nextNodeId: null,
    },

    // =========================================================================
    // COLE ON THE ROOFTOP
    // =========================================================================
    act5_cole_start: {
      id: 'act5_cole_start',
      speaker: 'cole',
      mood: 'desperate',
      cameraFocus: 'cole',
      text: 'Cole has one boot braced against a milk crate and both calloused hands clamped around the portable amp rig, gaffer tape wrapped around his soaked flannel sleeves. He grins sideways through the rain.',
      nextNodeId: 'act5_cole_line2',
    },
    act5_cole_line2: {
      id: 'act5_cole_line2',
      speaker: 'cole',
      mood: 'warm',
      cameraFocus: 'cole',
      text: '"Took you long enough, kid! Transformers are singing in F-sharp, the wind’s trying to steal my cabinet, and I wouldn’t trade this gig for Madison Square Garden."',
      options: [
        {
          id: 'act5_cole_opt_thanks',
          text: '"Cole, you don’t have to hold my mess together in a hurricane."',
          effects: {
            trustDelta: { cole: 5 },
          },
          nextNodeId: 'act5_cole_reply_thanks',
        },
        {
          id: 'act5_cole_opt_elena',
          text: '"I saw Mom in the corridor. She told me to turn it past the red."',
          condition: { flag: 'flag_act5_elena_visited' },
          effects: {
            trustDelta: { cole: 8 },
          },
          nextNodeId: 'act5_cole_reply_elena',
        },
        {
          id: 'act5_cole_opt_rig',
          text: '"How much juice does this transmitter actually have left?"',
          nextNodeId: 'act5_cole_reply_rig',
        },
      ],
    },
    act5_cole_reply_thanks: {
      id: 'act5_cole_reply_thanks',
      speaker: 'cole',
      mood: 'warm',
      cameraFocus: 'cole',
      text: '"Who said it’s just your mess? I’ve been hauling amps for Vance women since your mom could barely lift a Telecaster. Now quit apologizing and go get your signal on the air."',
      nextNodeId: null,
    },
    act5_cole_reply_elena: {
      id: 'act5_cole_reply_elena',
      speaker: 'cole',
      mood: 'vulnerable',
      cameraFocus: 'cole',
      text: 'Cole swallows hard, blinking rain out of his gray stubble. "Yeah. That sounds like Elena, all right. Blow the fuses if you have to, Peyton. I’ve got the cabinet."',
      nextNodeId: null,
    },
    act5_cole_reply_rig: {
      id: 'act5_cole_reply_rig',
      speaker: 'cole',
      mood: 'guarded',
      cameraFocus: 'cole',
      text: '"Long enough for one last chorus before the storm shorts the mast—or long enough for you and Jude to decide whether you’re even staying to play it. Make it count."',
      nextNodeId: null,
    },

    // =========================================================================
    // SLOANE ON THE ROOFTOP
    // =========================================================================
    act5_sloane_start: {
      id: 'act5_sloane_start',
      speaker: 'sloane',
      mood: 'desperate',
      cameraFocus: 'sloane',
      text: 'Sloane’s mustard jacket is dark with rain, her headphones slung crooked around her collarbone as she wrestles the aluminum FM repeater mast straight into the squall.',
      autoEffects: {
        playSfx: 'amp_spark',
      },
      options: [
        {
          id: 'act5_sloane_opt_expose',
          text: '"Still glad we burned Julian’s bridge live on your stage?"',
          condition: {
            choiceEquals: {
              choiceId: 'choice_act2_open_mic',
              value: 'expose_julian_live',
            },
          },
          nextNodeId: 'act5_sloane_expose',
        },
        {
          id: 'act5_sloane_opt_protect',
          text: '"You kept The Static Room standing when I kept my mouth shut."',
          condition: {
            choiceEquals: {
              choiceId: 'choice_act2_open_mic',
              value: 'protect_the_club',
            },
          },
          nextNodeId: 'act5_sloane_protect',
        },
      ],
      nextNodeId: 'act5_sloane_default',
    },
    act5_sloane_expose: {
      id: 'act5_sloane_expose',
      speaker: 'sloane',
      mood: 'warm',
      cameraFocus: 'sloane',
      text: '"Best worst financial decision I ever co-signed, Vance! Half the kids from that crowd are parked down in the alley right now with their car stereos tuned to 91.7."',
      nextNodeId: 'act5_sloane_close',
    },
    act5_sloane_protect: {
      id: 'act5_sloane_protect',
      speaker: 'sloane',
      mood: 'warm',
      cameraFocus: 'sloane',
      text: '"You bought this club one last night when it mattered, Peyton. Now don’t waste it—half of Pinehaven is waiting on dead air to hear what you’re really made of."',
      nextNodeId: 'act5_sloane_close',
    },
    act5_sloane_default: {
      id: 'act5_sloane_default',
      speaker: 'sloane',
      mood: 'warm',
      cameraFocus: 'sloane',
      text: '"I’ve got fifty watts of illegal pirate repeater pointed at the lighthouse and a bad attitude! Whenever you’re ready, guitarist, hit me."',
      nextNodeId: 'act5_sloane_close',
    },
    act5_sloane_close: {
      id: 'act5_sloane_close',
      speaker: 'sloane',
      mood: 'vulnerable',
      cameraFocus: 'sloane',
      text: '"Hey—listen to that guitar amp behind Cole before you decide. Something’s bleeding back through the preamp coil, and it isn’t radio static."',
      autoEffects: {
        trustDelta: { sloane: 5 },
      },
      nextNodeId: null,
    },

    // =========================================================================
    // MARA'S ECHO IN THE GUITAR AMP
    // =========================================================================
    act5_mara_start: {
      id: 'act5_mara_start',
      speaker: 'narrator',
      mood: 'ghostly',
      cameraFocus: 'mara',
      text: 'The hollow-body tube amp hums on standby, its pilot jewel pulsing turquoise-blue in time with the thunder. Through the speaker cloth, beneath 60-cycle hum, a familiar crooked laugh breaks through the feedback.',
      autoEffects: {
        playSfx: 'amp_spark',
      },
      nextNodeId: 'act5_mara_voice1',
    },
    act5_mara_voice1: {
      id: 'act5_mara_voice1',
      speaker: 'mara',
      mood: 'vulnerable',
      cameraFocus: 'mara',
      text: '"Peyton? God, please tell me this relay actually hits the roof... Listen, don’t smash the amp, okay? It’s me. I’m calling from a payphone two towns past the county line."',
      nextNodeId: 'act5_mara_voice2',
    },
    act5_mara_voice2: {
      id: 'act5_mara_voice2',
      speaker: 'mara',
      mood: 'ghostly',
      cameraFocus: 'mara',
      text: '"I didn’t leave you because of us. Julian came after my van, my mom’s lease, everything—said if I didn’t hand over Elena’s master reel, he’d bury me and you with it. So I stashed the B-Side for you to finish and ran dark to throw him off."',
      nextNodeId: 'act5_mara_voice3',
    },
    act5_mara_voice3: {
      id: 'act5_mara_voice3',
      speaker: 'peyton',
      mood: 'vulnerable',
      cameraFocus: 'peyton',
      text: '"Mara..." My knees nearly buckle against the wet tar paper. "You’re alive. You didn’t vanish—you left me the chord chart."',
      nextNodeId: 'act5_mara_voice4',
    },
    act5_mara_voice4: {
      id: 'act5_mara_voice4',
      speaker: 'mara',
      mood: 'warm',
      cameraFocus: 'mara',
      text: '"Always, idiot. Stop carrying everybody else’s ghosts on your back like you owe them rent. Play it, burn it, or drive until the salt air clears—just don’t lock yourself in October for me. I’ll find you on the dial."',
      autoEffects: {
        addClue: 'clue_mara_final_truth',
        setFlag: { flag_act5_mara_heard: true },
        trustDelta: { mara: 10 },
        playSfx: 'consequence_chime',
        showConsequence:
          'Mara is alive. She left the B-Side for you to finish—not as a gravestone, but as a lifeline.',
      },
      nextNodeId: null,
    },

    // =========================================================================
    // JUDE BY THE ROOFTOP NEON SIGN — CLIMACTIC FINALE
    // =========================================================================
    act5_jude_start: {
      id: 'act5_jude_start',
      speaker: 'narrator',
      mood: 'desperate',
      cameraFocus: 'jude',
      text: 'Lightning splits the clouds behind The Static Room’s buzzing rooftop neon sign. Jude stands at the edge of the cable snake, holding the battered 1984 Walkman between both palms. Through the clear plastic window, barely ten seconds of brown magnetic ribbon remain on the take-up spool.',
      autoEffects: {
        playSfx: 'lightning_crack',
        captureRewindCheckpoint: true,
      },
      nextNodeId: 'act5_jude_speak',
    },
    act5_jude_speak: {
      id: 'act5_jude_speak',
      speaker: 'jude',
      mood: 'vulnerable',
      cameraFocus: 'jude',
      text: '"Ten seconds of tape left, Peyton, and the storm’s ripping the repeater guy-wires loose. Whatever we do right now—we can’t rewind past the end of the reel."',
      nextNodeId: 'act5_jude_hand',
    },
    act5_jude_hand: {
      id: 'act5_jude_hand',
      speaker: 'jude',
      mood: 'warm',
      cameraFocus: 'jude',
      text: 'Jude reaches through the rain and closes his fingers tightly around my freezing hand. His knuckles are scraped raw from the amp crate, his eyes bright in the neon glare. "Your call, Vance. How does this record end?"',
      options: [
        {
          id: 'act5_choice_play_b_side',
          text: 'Shatter the Walkman & Play the B-Side Live',
          isMajorChoice: true,
          consequenceHint:
            'Break the rewind loop forever and broadcast Elena & Mara’s B-Side live across Pinehaven.',
          effects: {
            playSfx: 'glass_shatter',
            playTrack: 'people_always_leave',
          },
          nextNodeId: 'act5_end_play_b_side',
        },
        {
          id: 'act5_choice_rewind_october',
          text: 'One Last Rewind to October',
          isMajorChoice: true,
          consequenceHint:
            'Spend the final ten seconds of magnetic tape to fold time back to early October.',
          effects: {
            playSfx: 'rewind_start',
            playTrack: 'october_static',
          },
          nextNodeId: 'act5_end_rewind_october',
        },
        {
          id: 'act5_choice_burn_highway',
          text: 'Grab Jude & Burn the Highway South',
          isMajorChoice: true,
          condition: {
            anyOf: [
              {
                choiceEquals: {
                  choiceId: 'choice_act3_jude_promise',
                  value: 'run_away_together',
                },
              },
              { minTrust: { character: 'jude', value: 70 } },
            ],
          },
          consequenceHint:
            'Leave the tower to the storm, sprint for the 1963 Mercury Comet, and outrun Pinehaven together.',
          effects: {
            playSfx: 'amp_spark',
            playTrack: 'burn_the_feedback',
          },
          nextNodeId: 'act5_end_burn_highway',
        },
        {
          id: 'act5_choice_static_forever',
          text: 'Let the Signal Fade into Static',
          isMajorChoice: true,
          consequenceHint:
            'Stop fighting the clock and let the final ten seconds spool peacefully into morning.',
          effects: {
            playSfx: 'rewind_stop',
            playTrack: 'pier_rain_elegy',
          },
          nextNodeId: 'act5_end_static_forever',
        },
        {
          id: 'act5_choice_hold_on',
          text: '"Give me one more minute before the tape runs out."',
          nextNodeId: null,
        },
      ],
    },

    // =========================================================================
    // ENDING 1: PLAY THE B-SIDE LIVE
    // =========================================================================
    act5_end_play_b_side: {
      id: 'act5_end_play_b_side',
      speaker: 'peyton',
      mood: 'desperate',
      cameraFocus: 'peyton',
      isEpilogue: true,
      text: 'I don’t press rewind. I slam the 1984 Walkman hard against the wet steel parapet until its brittle housing splits wide open, and forty feet of spliced brown cassette ribbon whips loose into the salt wind like copper wire catching neon.',
      autoEffects: {
        unlockSketch: 'sketch_b_side_forever',
        unlockJournal: 'journal_act5_finale',
        setFlag: { flag_act5_ending_chosen: 'play_the_b_side' },
      },
      nextNodeId: 'act5_end_play_b_side_2',
    },
    act5_end_play_b_side_2: {
      id: 'act5_end_play_b_side_2',
      speaker: 'narrator',
      mood: 'warm',
      cameraFocus: 'wide',
      isEpilogue: true,
      text: 'Cole drops to one knee in ankle-deep puddles, jamming the quarter-inch lead into the silverface return jack while Sloane locks the FM repeater mast into the gale with gaffer tape and scraped knuckles. Vacuum tubes flare amber behind rain-soaked grille cloth.',
      nextNodeId: 'act5_end_play_b_side_3',
    },
    act5_end_play_b_side_3: {
      id: 'act5_end_play_b_side_3',
      speaker: 'narrator',
      mood: 'warm',
      cameraFocus: 'peyton',
      isEpilogue: true,
      text: 'Elena’s twelve-string rings out first—raw, hiss-drenched, and unvarnished—before Peyton shoulders her Jazzmaster, stomps the overdrive box with a muddy boot heel, and tears straight through the unfinished open-D turnaround.',
      nextNodeId: 'act5_end_play_b_side_4',
    },
    act5_end_play_b_side_4: {
      id: 'act5_end_play_b_side_4',
      speaker: 'narrator',
      mood: 'warm',
      cameraFocus: 'jude',
      isEpilogue: true,
      text: 'Jude plants his boots wide beneath the sputtering neon sign, leaning into his Ampeg bass until the low E rattles tar paper and the floorboards of The Static Room two stories below shudder like a hull in open water.',
      nextNodeId: 'act5_end_play_b_side_5',
    },
    act5_end_play_b_side_5: {
      id: 'act5_end_play_b_side_5',
      speaker: 'peyton',
      mood: 'warm',
      cameraFocus: 'wide',
      isEpilogue: true,
      text: 'Down along Harbor Street and the pier, car headlights blink on one by one as wet windshields catch 91.7 FM—parked hatchbacks, rusted pickups, and somewhere two towns past the county line, Mara pressing a payphone receiver tight against her ear to hear that crooked bridge break the static.',
      nextNodeId: 'act5_end_play_b_side_6',
    },
    act5_end_play_b_side_6: {
      id: 'act5_end_play_b_side_6',
      speaker: 'narrator',
      mood: 'warm',
      cameraFocus: 'wide',
      isEpilogue: true,
      text: 'When the storm cracks open at dawn, silver morning light hits The Static Room’s salt-streaked brick and fading cyan neon. Down in the alley, the 1963 Mercury Comet’s twin chrome tailpipes gleam beneath a stray strand of cassette ribbon tangled high in a birch branch.',
      nextNodeId: 'act5_end_play_b_side_7',
    },
    act5_end_play_b_side_7: {
      id: 'act5_end_play_b_side_7',
      speaker: 'elena',
      speakerLabel: '91.7 FM — Elena & Peyton',
      mood: 'ghostly',
      cameraFocus: 'wide',
      isEpilogue: true,
      text: 'Two voices—mother and daughter, cedar vinyl and coastal punk feedback—ring clear across Pinehaven until the morning tide comes in and nobody has to play the quiet version again.',
      autoEffects: {
        triggerEnding: 'play_the_b_side',
        showConsequence: 'Ending I: You shattered the Walkman and played the B-Side live.',
      },
      nextNodeId: null,
    },

    // =========================================================================
    // ENDING 2: REWIND TO OCTOBER
    // =========================================================================
    act5_end_rewind_october: {
      id: 'act5_end_rewind_october',
      speaker: 'peyton',
      mood: 'vulnerable',
      cameraFocus: 'peyton',
      isEpilogue: true,
      text: 'I can’t watch the splice snap in the gale. Not tonight. I jam my thumb onto the brass-worn REW button and hold it down until the capstan whines above pitch, hot metal biting my palm as the last ten seconds of oxide whirl backward across the head.',
      autoEffects: {
        unlockSketch: 'sketch_b_side_forever',
        unlockJournal: 'journal_act5_finale',
        setFlag: { flag_act5_ending_chosen: 'rewind_to_october' },
      },
      nextNodeId: 'act5_end_rewind_october_2',
    },
    act5_end_rewind_october_2: {
      id: 'act5_end_rewind_october_2',
      speaker: 'narrator',
      mood: 'ghostly',
      cameraFocus: 'wide',
      isEpilogue: true,
      text: 'Lightning freezes mid-fork above the harbor. Raindrops lift off the tar paper into bruised clouds, the crimson darkroom folds inside out, and Jude’s cold fingers slip gently from mine as the whole coastal storm sucks backward through a pinhole.',
      nextNodeId: 'act5_end_rewind_october_3',
    },
    act5_end_rewind_october_3: {
      id: 'act5_end_rewind_october_3',
      speaker: 'narrator',
      mood: 'warm',
      cameraFocus: 'wide',
      isEpilogue: true,
      text: 'Down in the alley, the 1963 Mercury Comet rolls backward through the rain, twin tailpipes inhaling white exhaust until dry October gravel settles beneath its whitewalls and torn cassette ribbons wind neatly back inside their plastic shells.',
      nextNodeId: 'act5_end_rewind_october_4',
    },
    act5_end_rewind_october_4: {
      id: 'act5_end_rewind_october_4',
      speaker: 'peyton',
      mood: 'warm',
      cameraFocus: 'peyton',
      isEpilogue: true,
      text: 'When I open my eyes, the driveway smells like cedar leaves, warm carburetor fuel, and fresh Sharpie ink. My sketchbook rests dry across my knees, Mara’s turquoise scarf hangs intact by the door, and Elena’s 7-inch sleeve sits uncreased beside my Jazzmaster case.',
      nextNodeId: 'act5_end_rewind_october_5',
    },
    act5_end_rewind_october_5: {
      id: 'act5_end_rewind_october_5',
      speaker: 'narrator',
      mood: 'warm',
      cameraFocus: 'wide',
      isEpilogue: true,
      text: 'Across the bay, crisp morning light hits The Static Room’s unlit neon marquee while Cole props the alley door open with a milk crate of cables—waiting for tonight’s load-in before Julian Cross ever sets foot in the VIP booth.',
      nextNodeId: 'act5_end_rewind_october_6',
    },
    act5_end_rewind_october_6: {
      id: 'act5_end_rewind_october_6',
      speaker: 'peyton',
      mood: 'vulnerable',
      cameraFocus: 'wide',
      isEpilogue: true,
      text: 'Through the Walkman window, the brown ribbon looks almost translucent now, flaking silver dust along the edges. You only get so many turns of the reel—but for one golden afternoon, Jude is walking up the gravel with two diner coffees, and everyone I love is still on the A-Side.',
      autoEffects: {
        triggerEnding: 'rewind_to_october',
        showConsequence: 'Ending II: You spent the last tape to rewind back to October.',
      },
      nextNodeId: null,
    },

    // =========================================================================
    // ENDING 3: BURN THE HIGHWAY SOUTH
    // =========================================================================
    act5_end_burn_highway: {
      id: 'act5_end_burn_highway',
      speaker: 'peyton',
      mood: 'desperate',
      cameraFocus: 'jude',
      isEpilogue: true,
      text: 'I look from the sparking repeater mast to Jude’s rain-slicked face in the pink neon glare—and for once, I stop trying to rescue an entire town before saving myself. "Forget the tower, Jude. Keys."',
      autoEffects: {
        unlockSketch: 'sketch_b_side_forever',
        unlockJournal: 'journal_act5_finale',
        setFlag: { flag_act5_ending_chosen: 'burn_the_highway' },
      },
      nextNodeId: 'act5_end_burn_highway_2',
    },
    act5_end_burn_highway_2: {
      id: 'act5_end_burn_highway_2',
      speaker: 'jude',
      mood: 'warm',
      cameraFocus: 'jude',
      isEpilogue: true,
      text: 'Jude barks out a stunned laugh straight into a thunderclap, stuffs the battered Walkman into my gig bag, and grabs my wrist. We take the rusted iron fire escape three steps at a time while Cole shouts a grin into the squall and Sloane salutes us with a roll of gaffer tape.',
      nextNodeId: 'act5_end_burn_highway_3',
    },
    act5_end_burn_highway_3: {
      id: 'act5_end_burn_highway_3',
      speaker: 'narrator',
      mood: 'warm',
      cameraFocus: 'wide',
      isEpilogue: true,
      text: 'In the alley behind The Static Room, the 1963 Mercury Comet’s straight-six coughs once, catches on the second turn, and roars through twin rusted tailpipes—spitting gray steam and unburned octane across puddles stained cyan by the club marquee.',
      nextNodeId: 'act5_end_burn_highway_4',
    },
    act5_end_burn_highway_4: {
      id: 'act5_end_burn_highway_4',
      speaker: 'narrator',
      mood: 'warm',
      cameraFocus: 'wide',
      isEpilogue: true,
      text: 'Tires bark over wet asphalt as Peyton drops the column shifter into Drive. Out the cracked vent window, a loose loop of snapped cassette ribbon whips out of her jacket pocket and flies away into the salt wind like a black kite tail.',
      nextNodeId: 'act5_end_burn_highway_5',
    },
    act5_end_burn_highway_5: {
      id: 'act5_end_burn_highway_5',
      speaker: 'narrator',
      mood: 'warm',
      cameraFocus: 'wide',
      isEpilogue: true,
      text: 'Highway 101 unspools beside black Pacific surf. Behind them, first morning light hits The Static Room’s wet rooftop sign, shrinking to a pink spark in the side mirror while the Jazzmaster case hums against the transmission tunnel.',
      nextNodeId: 'act5_end_burn_highway_6',
    },
    act5_end_burn_highway_6: {
      id: 'act5_end_burn_highway_6',
      speaker: 'peyton',
      mood: 'warm',
      cameraFocus: 'peyton',
      isEpilogue: true,
      text: 'Jude rests his scraped knuckles on the dash radio as a pirate 91.7 echo crackles once and dissolves into salt air and distant mariachi horns. People always leave—unless you put the pedal down and leave together.',
      autoEffects: {
        triggerEnding: 'burn_the_highway',
        showConsequence: 'Ending III: You grabbed Jude and burned the highway south.',
      },
      nextNodeId: null,
    },

    // =========================================================================
    // ENDING 4: LET THE SIGNAL FADE INTO STATIC
    // =========================================================================
    act5_end_static_forever: {
      id: 'act5_end_static_forever',
      speaker: 'peyton',
      mood: 'vulnerable',
      cameraFocus: 'peyton',
      isEpilogue: true,
      text: 'I take my thumb off every button. Inside the 1984 Walkman, the last ten seconds of brown magnetic ribbon pass quietly over the tape head—no splice, no rewind scream, no fist raised at the squall—until the mechanical stop clicks shut with a small, final clack.',
      autoEffects: {
        unlockSketch: 'sketch_b_side_forever',
        unlockJournal: 'journal_act5_finale',
        setFlag: { flag_act5_ending_chosen: 'static_forever' },
      },
      nextNodeId: 'act5_end_static_forever_2',
    },
    act5_end_static_forever_2: {
      id: 'act5_end_static_forever_2',
      speaker: 'narrator',
      mood: 'warm',
      cameraFocus: 'wide',
      isEpilogue: true,
      text: 'Sloane lowers the aluminum FM mast onto the gravel without a word and coils the coax neatly around her elbow. Cole clicks his tube rig onto standby, drapes his dry wool overshirt across my shivering shoulders, and leans quietly against the brick chimney.',
      nextNodeId: 'act5_end_static_forever_3',
    },
    act5_end_static_forever_3: {
      id: 'act5_end_static_forever_3',
      speaker: 'narrator',
      mood: 'vulnerable',
      cameraFocus: 'jude',
      isEpilogue: true,
      text: 'Jude sets the dead Walkman gently on the parapet ledge. A last harbor gust catches a frayed inch of leader tape poking from the cracked cassette shell, fluttering in the salt wind without tearing—while through the idle amp speaker, only clean coastal white noise hisses like surf on shingle.',
      nextNodeId: 'act5_end_static_forever_4',
    },
    act5_end_static_forever_4: {
      id: 'act5_end_static_forever_4',
      speaker: 'narrator',
      mood: 'warm',
      cameraFocus: 'wide',
      isEpilogue: true,
      text: 'Pale morning light finally hits The Static Room’s bruised magenta neon, warming wet cedar and brick across the harbor. Down in the alley, the 1963 Mercury Comet sits silent beside the curb, rain beading evenly along its cold chrome tailpipes.',
      nextNodeId: 'act5_end_static_forever_5',
    },
    act5_end_static_forever_5: {
      id: 'act5_end_static_forever_5',
      speaker: 'peyton',
      mood: 'vulnerable',
      cameraFocus: 'peyton',
      isEpilogue: true,
      text: 'Even after the needle lifts off the wax, the room isn’t empty. Nobody ran, nobody froze October in amber, and nobody had to out-shout the sky to prove they loved the people they lost.',
      nextNodeId: 'act5_end_static_forever_6',
    },
    act5_end_static_forever_6: {
      id: 'act5_end_static_forever_6',
      speaker: 'peyton',
      mood: 'neutral',
      cameraFocus: 'wide',
      isEpilogue: true,
      text: 'Cole cracks the fire door to put a pot of coffee on, Jude laces his fingers loosely through mine, and for the first time since my mother died, Pinehaven wakes ordinary beneath a clearing sky—and I let a song finish.',
      autoEffects: {
        triggerEnding: 'static_forever',
        showConsequence: 'Ending IV: You let the final signal soften into quiet static.',
      },
      nextNodeId: null,
    },
  },

  momentOfCalm: {
    id: 'calm_act5_rooftop',
    title: 'Eye of the Storm Over Pinehaven',
    trackId: 'people_always_leave',
    durationSeconds: 30,
    lines: [
      'Up here on the tar-paper roof of The Static Room, the gale smells of crushed pine needles, ozone, and cold Pacific salt. Below the parapet, wet asphalt mirrors bruised pink neon like spilled watercolor.',
      'Across the black harbor, the Pinehaven lighthouse sweeps its pale blade through sheets of rain—catching Mara’s empty pier, the motel strip, and the dark hill where Mom’s house still keeps its porch light off.',
      'For the first time in weeks, your thumb isn’t hovering over the Walkman’s rewind key. Your sketchbook is soaked through at the corners, ink bleeding softly across every "People always leave" you ever wrote in margin armor.',
      'Behind you, Cole leans his shoulder into the amp cabinet, Sloane grins into the teeth of the wind, and Jude keeps glancing back just to be sure you’re still standing on the concrete.',
      'Ten seconds of magnetic tape remain on the spool. Whatever chord comes next, you don’t have to play it in secret anymore.',
    ],
  },
};

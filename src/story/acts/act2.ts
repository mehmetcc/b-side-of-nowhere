import type { ActScript } from '../../types';

export const act2Script: ActScript = {
  act: 2,
  title: 'Feedback Loop',
  subtitle: 'The Static Room Indie Club & Backstage Greenroom',
  epigraph:
    '"Turn the monitor up until the room remembers who stood here before the lights went dark."',
  initialObjective:
    'Check in with Cole and Jude at The Static Room, inspect the stage rig, and find out what Sloane knows at the KPINE booth.',
  defaultTrack: 'velvet_feedback',
  momentOfCalm: {
    id: 'calm_act2_backstage',
    title: 'Stacked Amps in the Greenroom',
    trackId: 'velvet_feedback',
    durationSeconds: 26,
    lines: [
      'The twin Marshall cabinets still hold the ghosts of a hundred basement tours—scuffed tolex, masking-tape EQ marks, and the faint copper-and-ozone perfume of tubes cooling down in the dark.',
      'Behind the drywall, the bass line from the front room turns into a slow tidal pulse, vibrating right up through the soles of my Converse until my ribcage keeps time on its own.',
      'Mara used to sit cross-legged on top of this exact speaker stack with a half-empty cherry soda, yelling chord changes at Jude while I scribbled band names onto my knuckles in black Sharpie.',
      'Mom always said the best rooms in any coastal town were the ones built out of damp cedar and stubbornness—places that smelled like spilled beer, wet wool, and someone refusing to turn twenty-five quietly.',
      'For twenty-six seconds, Julian Cross does not own the deed, the clock over the load-in door is unplugged, and nobody I love has gone missing yet.',
      'Just sixty-cycle hum, warm vacuum glass, and the quiet promise that if I hit the strings hard enough tonight, the static might finally answer back.',
    ],
  },
  hotspots: {
    act2_stage_rig: {
      id: 'act2_stage_rig',
      label: 'Stage Rig & House Amps',
      action: 'USE',
      dialogueStartNodeId: 'act2_stage_rig_entry',
    },
    act2_fuse_box: {
      id: 'act2_fuse_box',
      label: 'Backstage Fuse Box',
      action: 'USE',
      dialogueStartNodeId: 'act2_fuse_box_entry',
    },
    act2_soundboard: {
      id: 'act2_soundboard',
      label: 'Club Soundboard & Torn Setlist',
      action: 'LOOK',
      dialogueStartNodeId: 'act2_soundboard_start',
    },
    act2_neon_bar: {
      id: 'act2_neon_bar',
      label: 'Neon Bar & Tip Jar',
      action: 'LOOK',
      dialogueStartNodeId: 'act2_neon_bar_start',
    },
    act2_merch_table: {
      id: 'act2_merch_table',
      label: 'Indie Merch Table',
      action: 'USE',
      dialogueStartNodeId: 'act2_merch_table_start',
    },
    act2_mara_wall: {
      id: 'act2_mara_wall',
      label: 'Mara Polaroid Wall',
      action: 'LOOK',
      dialogueStartNodeId: 'act2_mara_wall_start',
    },
    act2_greenroom_mirror: {
      id: 'act2_greenroom_mirror',
      label: 'Stickered Greenroom Mirror',
      action: 'LOOK',
      dialogueStartNodeId: 'act2_mirror_start',
    },
    act2_amp_calm: {
      id: 'act2_amp_calm',
      label: 'Stacked Amps (Moment of Calm)',
      action: 'SIT',
      dialogueStartNodeId: 'act2_amp_calm_fallback',
      isMomentOfCalm: true,
      momentOfCalmId: 'calm_act2_backstage',
    },
    act2_cole_talk: {
      id: 'act2_cole_talk',
      label: 'Cole (Behind the Bar)',
      action: 'TALK',
      dialogueStartNodeId: 'act2_cole_entry',
    },
    act2_sloane_talk: {
      id: 'act2_sloane_talk',
      label: 'Sloane (KPINE 91.7 Booth)',
      action: 'TALK',
      dialogueStartNodeId: 'act2_sloane_entry',
    },
    act2_julian_talk: {
      id: 'act2_julian_talk',
      label: 'Julian Cross (VIP Corner)',
      action: 'TALK',
      dialogueStartNodeId: 'act2_julian_entry',
    },
    act2_jude_backstage: {
      id: 'act2_jude_backstage',
      label: 'Jude (Backstage)',
      action: 'TALK',
      dialogueStartNodeId: 'act2_jude_entry',
    },
    act2_exit_pier: {
      id: 'act2_exit_pier',
      label: 'Back Alley to Pinehaven Pier',
      action: 'USE',
      dialogueStartNodeId: 'act2_exit_pier_start',
      condition: { flag: 'flag_act2_choice_made' },
      isExitToNextAct: true,
    },
  },
  dialogues: {
    // -----------------------------------------------------------------------
    // 1. STAGE RIG (Sabotage Blowout -> Rewind/Fuse Box -> Live Gig -> Choice #2)
    // -----------------------------------------------------------------------
    act2_stage_rig_entry: {
      id: 'act2_stage_rig_entry',
      speaker: 'peyton',
      mood: 'neutral',
      cameraFocus: 'hotspot',
      text: 'The Static Room stage sits knee-high above a floor scarred by twenty years of combat boots and spilled PBR. A battered silverface Twin Reverb waits beside Jude’s drum kit, its standby jewel blinking red.',
      options: [
        {
          id: 'rig_opt_post_gig_mic',
          text: 'Step back up to the live vocal mic while the feedback still rings.',
          nextNodeId: 'act2_post_gig_mic',
          condition: {
            anyOf: [
              { flag: 'flag_act2_gig_done' },
              { flag: 'minigame_live_gig_completed' },
            ],
            notFlag: 'flag_act2_choice_made',
          },
        },
        {
          id: 'rig_opt_after_choice',
          text: 'Run your palm along the cooling amp grille.',
          nextNodeId: 'act2_stage_rig_aftermath',
          condition: { flag: 'flag_act2_choice_made' },
        },
        {
          id: 'rig_opt_play_safe',
          text: 'Plug in the Jazzmaster and count Jude in for the set.',
          nextNodeId: 'act2_stage_rig_play_intro',
          condition: {
            flag: 'flag_act2_fuse_disarmed',
            notFlag: 'flag_act2_gig_done',
          },
        },
        {
          id: 'rig_opt_unpowered',
          text: 'Check the Twin Reverb power switch and standby lamp.',
          nextNodeId: 'act2_stage_rig_unpowered_check',
          condition: {
            notFlag: 'flag_act2_fuse_disarmed',
          },
        },
      ],
    },

    act2_stage_rig_unpowered_check: {
      id: 'act2_stage_rig_unpowered_check',
      speaker: 'peyton',
      mood: 'guarded',
      cameraFocus: 'hotspot',
      text: 'The silverface Twin sits silent behind the vocal mic, coiled patch cable resting across the reverb tank.',
      options: [
        {
          id: 'rig_opt_blown_check',
          text: 'Check the scorched output jack and dead standby lamp.',
          nextNodeId: 'act2_stage_rig_blown_already',
          condition: {
            flag: 'flag_act2_amp_blown',
          },
        },
        {
          id: 'rig_opt_sabotage_trigger',
          text: 'Plug in and flip the Twin Reverb off standby for soundcheck.',
          nextNodeId: 'act2_stage_rig_blowout_1',
          condition: {
            notFlag: 'flag_act2_amp_blown',
          },
        },
      ],
    },

    act2_stage_rig_blowout_1: {
      id: 'act2_stage_rig_blowout_1',
      speaker: 'narrator',
      mood: 'angry',
      cameraFocus: 'hotspot',
      text: 'The instant Peyton strikes an open E minor, the Twin Reverb shrieks like a torn siren. A blue arc snaps behind the grille cloth—smoke curls out of the transformer vent, and every house sconce flickers dead for two long heartbeats.',
      autoEffects: {
        setFlag: { flag_act2_amp_blown: true },
        playSfx: 'amp_spark',
        addClue: 'clue_pier4_tape',
        setObjective:
          'Rewind [R] before the blowout to disarm the backstage fuse box—or patch the blown circuit.',
      },
      nextNodeId: 'act2_stage_rig_blowout_2',
    },

    act2_stage_rig_blowout_2: {
      id: 'act2_stage_rig_blowout_2',
      speaker: 'julian',
      mood: 'guarded',
      cameraFocus: 'julian',
      text: 'Through the haze near the stage wings, Julian Cross lowers a matte-black phone from his mouth. He thinks the hum hides his voice: "Relax. The club breaker blew right on cue. Just make sure nobody touches the Pier 4 tape in her van before midnight."',
      nextNodeId: 'act2_stage_rig_blowout_3',
    },

    act2_stage_rig_blowout_3: {
      id: 'act2_stage_rig_blowout_3',
      speaker: 'peyton',
      mood: 'desperate',
      cameraFocus: 'peyton',
      text: 'Son of a—that wasn’t old wiring. Somebody spiked the circuit from the backstage fuse box so we couldn’t play tonight. If I rewind [R] before touching the switch, I can pull the trap before it fries the amp. Or I’ll have to rig a spare fuse in the dark.',
      nextNodeId: null,
    },

    act2_stage_rig_blown_already: {
      id: 'act2_stage_rig_blown_already',
      speaker: 'peyton',
      mood: 'guarded',
      cameraFocus: 'hotspot',
      text: 'The Twin Reverb smells like burnt varnish and ruined copper. Nothing’s coming out of this cabinet until I either rewind [R] past the sabotage or check the backstage fuse box for a backup bypass.',
      nextNodeId: null,
    },

    act2_stage_rig_play_intro: {
      id: 'act2_stage_rig_play_intro',
      speaker: 'jude',
      mood: 'warm',
      cameraFocus: 'jude',
      text: 'Jude spins a hickory stick between his fingers and nods toward the darkened floor, where thirty townies and half the college station are crowding the rail. "Breaker’s clean. Amp’s purring. Just like October, Vance—don’t hold back."',
      nextNodeId: 'act2_stage_rig_play_go',
    },

    act2_stage_rig_play_go: {
      id: 'act2_stage_rig_play_go',
      speaker: 'peyton',
      mood: 'vulnerable',
      cameraFocus: 'peyton',
      text: 'I cinch the guitar strap tight across my collarbone, taste the salt air still clinging to my jacket, and hit the first downstroke hard enough to rattle the neon behind the bar.',
      autoEffects: {
        setFlag: { flag_act2_gig_done: true },
        triggerMinigame: 'live_gig',
      },
      nextNodeId: 'act2_post_gig_mic',
    },

    act2_stage_rig_aftermath: {
      id: 'act2_stage_rig_aftermath',
      speaker: 'peyton',
      mood: 'neutral',
      cameraFocus: 'hotspot',
      text: 'Feedback still ghosts through the wedges like distant surf. Whatever happens next with Julian, this room heard us tonight. Cole’s watching the door, and Jude’s already slinging his snare case by the alley exit.',
      nextNodeId: null,
    },

    // -----------------------------------------------------------------------
    // 2. BACKSTAGE FUSE BOX (Rewind Puzzle A + Safe Fallback Repair)
    // -----------------------------------------------------------------------
    act2_fuse_box_entry: {
      id: 'act2_fuse_box_entry',
      speaker: 'peyton',
      mood: 'neutral',
      cameraFocus: 'hotspot',
      text: 'The steel breaker panel beside the load-in curtain buzzes like a hornet’s nest trapped behind painted sheet metal.',
      options: [
        {
          id: 'fuse_opt_already_safe',
          text: 'Check the latched breaker door.',
          nextNodeId: 'act2_fuse_box_safe_check',
          condition: { flag: 'flag_act2_fuse_disarmed' },
        },
        {
          id: 'fuse_opt_open_panel',
          text: 'Unlatch the steel breaker door and look inside.',
          nextNodeId: 'act2_fuse_box_open',
          condition: { notFlag: 'flag_act2_fuse_disarmed' },
        },
      ],
    },

    act2_fuse_box_open: {
      id: 'act2_fuse_box_open',
      speaker: 'peyton',
      mood: 'guarded',
      cameraFocus: 'hotspot',
      text: 'Inside the panel, rows of heavy cloth-insulated leads crowd around the stage-right bus bar.',
      options: [
        {
          id: 'fuse_opt_rewind_disarm',
          text: 'Trace Julian’s sabotage: unhook the hidden copper jumper wire before the amp blows.',
          nextNodeId: 'act2_fuse_box_disarmed_clean',
          isRewindInsight: true,
          consequenceHint: 'Disarms the sabotage cleanly before the blowout.',
          condition: {
            hasClue: 'clue_pier4_tape',
            notFlag: 'flag_act2_amp_blown',
          },
          effects: {
            setFlag: { flag_act2_fuse_disarmed: true },
            addRewindInsight: 'insight_saved_amp',
            unlockSketch: 'sketch_girls_with_guitars',
            playSfx: 'rewind_stop',
            showConsequence:
              'You pulled the rigged jumper wire from the fuse box before the amp could blow.',
            setObjective: 'Take the stage rig with Jude and play the set.',
          },
        },
        {
          id: 'fuse_opt_fallback_repair',
          text: 'Bypass the scorched stage breaker with a spare 30-amp cartridge fuse.',
          nextNodeId: 'act2_fuse_box_patched',
          condition: {
            flag: 'flag_act2_amp_blown',
          },
          effects: {
            setFlag: { flag_act2_fuse_disarmed: true },
            playSfx: 'ink_click',
            showConsequence:
              'You jerry-rigged a spare fuse into the panel so the stage rig has clean power.',
            setObjective: 'Head back to the stage rig and play the set with Jude.',
          },
        },
        {
          id: 'fuse_opt_inspect_blind',
          text: 'Inspect the humming wires carefully without touching live lugs.',
          nextNodeId: 'act2_fuse_box_ominous',
          condition: {
            notFlag: 'flag_act2_amp_blown',
          },
        },
      ],
    },

    act2_fuse_box_ominous: {
      id: 'act2_fuse_box_ominous',
      speaker: 'peyton',
      mood: 'guarded',
      cameraFocus: 'hotspot',
      text: 'A mess of 1970s cloth wiring hums ominously behind the lugs, smelling faintly of hot dust and fresh solder. Without knowing which lead was tampered with, yanking wires blind could short the whole club. Better check the stage rig—or come back once I know what Julian’s goon touched.',
      nextNodeId: null,
    },

    act2_fuse_box_disarmed_clean: {
      id: 'act2_fuse_box_disarmed_clean',
      speaker: 'peyton',
      mood: 'warm',
      cameraFocus: 'hotspot',
      text: 'There it is—a bright copper jumper bridged straight from the 220 dryer feed onto the stage-right bus bar. Idiots didn’t even tape the lugs. I use the rubber handle of Cole’s pliers to yank it free, and the angry buzz drops to a clean, steady purr. Out on the floor, Jude catches my eye and grins—just two kids with beat-up guitars keeping the lights on.',
      nextNodeId: null,
    },

    act2_fuse_box_patched: {
      id: 'act2_fuse_box_patched',
      speaker: 'peyton',
      mood: 'neutral',
      cameraFocus: 'hotspot',
      text: 'The main stage lug is blackened where the surge hit, and sure enough, there’s a clipped jumper wire curled in the dust below. I swap in the backup 30-amp cartridge fuse from Cole’s emergency tin and snap the latch shut. Not pretty—I still wish I’d caught it before the spark—but the stage rig’s alive again.',
      nextNodeId: null,
    },

    act2_fuse_box_safe_check: {
      id: 'act2_fuse_box_safe_check',
      speaker: 'peyton',
      mood: 'neutral',
      cameraFocus: 'hotspot',
      text: 'The breaker panel is running cool and quiet now. Julian’s little technical difficulty is officially dead.',
      nextNodeId: null,
    },

    // -----------------------------------------------------------------------
    // 3. SOUNDBOARD & TORN SETLIST (References Act 1 Choice)
    // -----------------------------------------------------------------------
    act2_soundboard_start: {
      id: 'act2_soundboard_start',
      speaker: 'peyton',
      mood: 'neutral',
      cameraFocus: 'hotspot',
      text: 'A 16-channel Mackie board patched together with gaffer tape and stubbornness. Taped beside the master fader is tonight’s torn setlist—and underneath it, an older yellow legal sheet in Mara’s jagged left-handed scrawl.',
      options: [
        {
          id: 'soundboard_cover_branch',
          text: 'Read the margin note Jude added after the driveway.',
          nextNodeId: 'act2_soundboard_cover_note',
          condition: {
            anyOf: [
              { choiceEquals: { choiceId: 'choice_act1_jude_debt', value: 'cover_for_jude' } },
              { choiceEquals: { choiceId: 'choice_act1_jude_debt', value: 'cover_jude' } },
            ],
          },
        },
        {
          id: 'soundboard_truth_branch',
          text: 'Read the crossed-out track order beside Jude’s name.',
          nextNodeId: 'act2_soundboard_truth_note',
          condition: {
            choiceEquals: { choiceId: 'choice_act1_jude_debt', value: 'force_the_truth' },
          },
        },
        {
          id: 'soundboard_mara_note',
          text: 'Examine Mara’s old EQ marks on Channel 4.',
          nextNodeId: 'act2_soundboard_mara_channel',
        },
      ],
    },

    act2_soundboard_cover_note: {
      id: 'act2_soundboard_cover_note',
      speaker: 'peyton',
      mood: 'warm',
      cameraFocus: 'hotspot',
      text: 'At the bottom of tonight’s setlist, Jude drew a lopsided cassette and wrote: "Owe you one, P. No cops, no shortcuts—we earn our way out." Covering for him about that pawned amp bought him breathing room, even if half this town thinks we’re both reckless.',
      nextNodeId: null,
    },

    act2_soundboard_truth_note: {
      id: 'act2_soundboard_truth_note',
      speaker: 'peyton',
      mood: 'guarded',
      cameraFocus: 'hotspot',
      text: 'Jude scratched out three song titles in hard ballpoint until the paper tore. In the margin he wrote: "Half-split tonight. I’ll clear the pawn debt myself." Forcing him to own up about that receipt put distance between us—clean, honest, and sharp as a snapped B-string.',
      nextNodeId: null,
    },

    act2_soundboard_mara_channel: {
      id: 'act2_soundboard_mara_channel',
      speaker: 'peyton',
      mood: 'vulnerable',
      cameraFocus: 'hotspot',
      text: 'Strip of white board tape under fader four: "MARA VOX — ROLL OFF 120HZ, DON’T KILL THE ROOM." Cole never peeled it off. Watching a club board remember someone’s voice better than the police report did makes my throat ache.',
      nextNodeId: null,
    },

    // -----------------------------------------------------------------------
    // 4. NEON BAR & TIP JAR
    // -----------------------------------------------------------------------
    act2_neon_bar_start: {
      id: 'act2_neon_bar_start',
      speaker: 'peyton',
      mood: 'neutral',
      cameraFocus: 'hotspot',
      text: 'Cyan neon from the Static Room marquee bleeds across a warped mahogany bar top carved with three decades of band initials. Beside the register sits a cracked pickle jar stuffed with crumpled singles, guitar picks, and a faded green "SAVE THE STATIC" flyer.',
      nextNodeId: 'act2_neon_bar_2',
    },

    act2_neon_bar_2: {
      id: 'act2_neon_bar_2',
      speaker: 'peyton',
      mood: 'guarded',
      cameraFocus: 'hotspot',
      text: 'The flyer lists Friday midnight as the deadline on the building’s delinquent tax lien. Julian Cross didn’t come here tonight for the cheap lager—he came to watch the clock run out on the only place in Pinehaven that never sold out.',
      nextNodeId: null,
    },

    // -----------------------------------------------------------------------
    // 5. INDIE MERCH TABLE (Unlocks velvet_feedback vinyl + sketch_static_room_neon)
    // -----------------------------------------------------------------------
    act2_merch_table_start: {
      id: 'act2_merch_table_start',
      speaker: 'peyton',
      mood: 'warm',
      cameraFocus: 'hotspot',
      text: 'A folding card table draped in black velvet holds hand-numbered cassettes, enamel safety-pin badges, and a milk crate of seven-inch singles pressed by Glass Marigold in somebody’s garage up the coast.',
      autoEffects: {
        unlockVinyl: 'velvet_feedback',
        unlockSketch: 'sketch_static_room_neon',
        playSfx: 'page_turn',
      },
      nextNodeId: 'act2_merch_table_2',
    },

    act2_merch_table_2: {
      id: 'act2_merch_table_2',
      speaker: 'peyton',
      mood: 'vulnerable',
      cameraFocus: 'peyton',
      text: 'I slip a dusty "Velvet Feedback" pressing into my tote—Elena always said you never leave a small club empty-handed if you want the music to survive the drive home—and sketch the cyan neon bleeding across the wet floorboards in my notebook.',
      nextNodeId: null,
    },

    // -----------------------------------------------------------------------
    // 6. MARA MEMORIAL POLAROID WALL (Backstory + journal_act2_static_room)
    // -----------------------------------------------------------------------
    act2_mara_wall_start: {
      id: 'act2_mara_wall_start',
      speaker: 'peyton',
      mood: 'vulnerable',
      cameraFocus: 'hotspot',
      text: 'Near the greenroom archway, a corkboard holds forty Polaroids pinned with rusted brass tacks. Every one of them has Mara Vance grinning like she owns the tide—perched on van roofs, tuning a bass with her teeth, holding up a cassette labeled OCTOBER B-SIDE.',
      autoEffects: {
        unlockJournal: 'journal_act2_static_room',
      },
      nextNodeId: 'act2_mara_wall_2',
    },

    act2_mara_wall_2: {
      id: 'act2_mara_wall_2',
      speaker: 'peyton',
      mood: 'warm',
      cameraFocus: 'hotspot',
      text: 'Pinned right beside the brass tacks is a bleached-out shot from the February blackout gig—when the club’s main breaker tripped mid-chorus, Mara climbed straight onto a dead monitor wedge in soaked Doc Martens, yelled the count over thirty cheering townies, and had Jude hammering the snare rim while we finished the bridge unplugged. Below it, we’re all half-blurry at 3 a.m. in sea fog, wheezing with laughter over a U-Haul dolly with one busted wheel.',
      nextNodeId: 'act2_mara_wall_3',
    },

    act2_mara_wall_3: {
      id: 'act2_mara_wall_3',
      speaker: 'peyton',
      mood: 'ghostly',
      cameraFocus: 'peyton',
      text: 'Just past the corkboard’s edge, somebody painted twice over the greenroom archway and still couldn’t erase the deep gouges Mara carved into the drywall with a broken 5A drumstick—three jagged chord voicings (F#m7 — Dmaj7 — A/C#) scratched down to the gypsum dust after a three-hour soundcheck fight, because she swore she’d forget the turnaround by morning if she didn’t scar the room. Beneath it sits the last Polaroid, dated October 14—two nights before her van turned up cold near Pier 4 with the tape deck ripped out, someone in a tailored overcoat half-caught in the flash glare by the payphone.',
      nextNodeId: 'act2_mara_wall_4',
    },

    act2_mara_wall_4: {
      id: 'act2_mara_wall_4',
      speaker: 'peyton',
      mood: 'angry',
      cameraFocus: 'peyton',
      text: 'Sheriff’s office called it a runaway kid chasing Portland. They never asked why a girl who carved chords into club drywall rather than lose a bridge left her favorite leather jacket folded neat on the passenger seat. People don’t just evaporate, Mara. Somebody pulled the plug.',
      nextNodeId: null,
    },

    // -----------------------------------------------------------------------
    // 7. STICKERED GREENROOM MIRROR
    // -----------------------------------------------------------------------
    act2_mirror_start: {
      id: 'act2_mirror_start',
      speaker: 'peyton',
      mood: 'vulnerable',
      cameraFocus: 'hotspot',
      text: 'Half the vanity glass is buried under peeling tour stickers—Static Choir, Night Ferry, KPINE 91.7, Glass Marigold, and a crooked heart drawn in silver paint pen beside a dog-eared Harbor & Pine flyer wedged into the frame. In the clear patch in the center, my smudged eyeliner looks older than twenty-two.',
      nextNodeId: 'act2_mirror_2',
    },

    act2_mirror_2: {
      id: 'act2_mirror_2',
      speaker: 'peyton',
      mood: 'warm',
      cameraFocus: 'hotspot',
      text: 'An inch to the left of the mirror molding, the greenroom drywall still wears Mara’s handwriting in splintered plaster: Em9 — Cmaj7 — G/B — Dsus4 // PLAY IT LOUDER THAN THE RENT. Two in the morning after our first sold-out Static Room Friday, she snapped a hickory drumstick over Jude’s floor tom, jammed the jagged tip straight into the wall, and carved the whole B-side progression while yelling over the ringing in our ears that a real song ought to leave teeth marks in the paint. I spent ten minutes brushing white gypsum dust off her leather shoulders while Cole threatened to dock our beer tabs.',
      nextNodeId: 'act2_mirror_3',
    },

    act2_mirror_3: {
      id: 'act2_mirror_3',
      speaker: 'peyton',
      mood: 'ghostly',
      cameraFocus: 'peyton',
      text: 'When I tilt my chin into the amber vanity bulb, it’s eerie how much I look like Elena on the back sleeve of her ’89 seven-inch. Same stubborn jaw. Same habit of biting the inside of my cheek right before I say something I can’t take back.',
      nextNodeId: 'act2_mirror_4',
    },

    act2_mirror_4: {
      id: 'act2_mirror_4',
      speaker: 'peyton',
      mood: 'vulnerable',
      cameraFocus: 'peyton',
      text: 'I press my thumb over the silver paint-pen heart Mara scrawled on the glass before our first headline slot—NO ENCORES UNDER 110dB. If Julian Cross buys out the lease tomorrow, a demolition crew will skim-coat over these carved chords by Monday morning like none of us ever made a sound in this town.',
      nextNodeId: null,
    },

    // -----------------------------------------------------------------------
    // 8. MOMENT OF CALM FALLBACK DIALOGUE NODE (Graph completeness)
    // -----------------------------------------------------------------------
    act2_amp_calm_fallback: {
      id: 'act2_amp_calm_fallback',
      speaker: 'peyton',
      mood: 'vulnerable',
      cameraFocus: 'hotspot',
      text: 'I lean back against the warm vinyl grill cloth of the amp stack and let the sixty-cycle hum drown out the clock on the wall.',
      nextNodeId: null,
    },

    // -----------------------------------------------------------------------
    // 9. COLE BEHIND THE BAR (Reacts to Act 1 Choice + Buyout Context)
    // -----------------------------------------------------------------------
    act2_cole_entry: {
      id: 'act2_cole_entry',
      speaker: 'cole',
      mood: 'neutral',
      cameraFocus: 'cole',
      text: 'Cole wipes down a pint glass with a towel that’s seen better decades, his scarred knuckles moving on muscle memory while his eyes track Julian Cross across the room.',
      options: [
        {
          id: 'cole_opt_covered_jude',
          text: '"About Jude’s amp—power tube blew out in my driveway. We’re borrowing a backup."',
          nextNodeId: 'act2_cole_warm_reaction',
          condition: {
            anyOf: [
              { choiceEquals: { choiceId: 'choice_act1_jude_debt', value: 'cover_for_jude' } },
              { choiceEquals: { choiceId: 'choice_act1_jude_debt', value: 'cover_jude' } },
            ],
          },
        },
        {
          id: 'cole_opt_forced_truth',
          text: '"About Jude’s Ampeg—I didn’t lie for him this afternoon. He pawned it."',
          nextNodeId: 'act2_cole_gruff_reaction',
          condition: {
            choiceEquals: { choiceId: 'choice_act1_jude_debt', value: 'force_the_truth' },
          },
        },
        {
          id: 'cole_opt_buyout',
          text: '"What’s Julian Cross actually offering for The Static Room?"',
          nextNodeId: 'act2_cole_buyout_info',
        },
        {
          id: 'cole_opt_1989_scene',
          text: '"How’s tonight’s soundcheck feeling behind the board—and how does this room compare to Mom’s ’89 band?"',
          nextNodeId: 'act2_cole_1989_intro',
        },
      ],
    },

    act2_cole_warm_reaction: {
      id: 'act2_cole_warm_reaction',
      speaker: 'cole',
      mood: 'warm',
      cameraFocus: 'cole',
      text: '"Yeah, well. Word travels faster than rent in Pinehaven." Cole sets a glass of ginger ale with lime in front of Peyton without charging. "You stood by Jude when it would’ve been real easy to let him sink. Elena raised a good kid—just don’t let his loyalty blind you to the shark in the corner booth."',
      nextNodeId: 'act2_cole_buyout_info',
    },

    act2_cole_gruff_reaction: {
      id: 'act2_cole_gruff_reaction',
      speaker: 'cole',
      mood: 'guarded',
      cameraFocus: 'cole',
      text: 'Cole’s jaw tightens as he sets the towel down. "Yeah, I heard. Kid’s got dirt under his fingernails and pride where his brains ought to be, though throwing him to the wolves out front didn’t make tonight’s load-in any smoother. Still—maybe someone had to tell him the truth before he ran out of road."',
      nextNodeId: 'act2_cole_buyout_info',
    },

    act2_cole_buyout_info: {
      id: 'act2_cole_buyout_info',
      speaker: 'cole',
      mood: 'desperate',
      cameraFocus: 'cole',
      text: '"Cross bought up the back-tax note on this block through some Seattle shell firm. Midnight tomorrow, either I sign the lease transfer for pennies or the city pulls my liquor license over an unpermitted stage rewire. Funny thing is, I didn’t rewire a damn thing—so keep your eyes open around that backstage fuse box."',
      nextNodeId: null,
    },

    act2_cole_1989_intro: {
      id: 'act2_cole_1989_intro',
      speaker: 'cole',
      mood: 'warm',
      cameraFocus: 'cole',
      text: 'Cole sets the pint glass down gently, the tension in his shoulders easing for the first time all night. "God, ’89. Whole coast felt wired back then. Before Cross put everything on automated playlists, half the cannery kids and college dropouts in Pinehaven packed this room every Thursday—four bands sharing one busted Peavey monitor and a coffee can at the door."',
      nextNodeId: 'act2_cole_1989_branch',
    },

    act2_cole_1989_branch: {
      id: 'act2_cole_1989_branch',
      speaker: 'cole',
      mood: 'warm',
      cameraFocus: 'cole',
      text: '"Your mom’s three-piece used to blow the roof off the rafters before the first chorus even landed. What’re you trying to dial in before doors—soundcheck notes, or the ghosts from that lineup?"',
      options: [
        {
          id: 'cole_opt_1989_soundcheck_mix',
          text: '"Give me the honest soundcheck read—how are Jude and I sitting in the mix tonight?"',
          nextNodeId: 'act2_cole_1989_soundcheck_reply',
        },
        {
          id: 'cole_opt_1989_lost_band',
          text: '"Tell me about Elena’s lost ’89 band. Everybody acts like she was a solo act."',
          nextNodeId: 'act2_cole_1989_band_reply',
        },
      ],
    },

    act2_cole_1989_soundcheck_reply: {
      id: 'act2_cole_1989_soundcheck_reply',
      speaker: 'cole',
      mood: 'warm',
      cameraFocus: 'cole',
      text: '"Your Jazzmaster cuts right around two kilohertz—exact same salt-water snarl Elena got when she ran her twelve-string hot enough to rattle the beer signs. Back in ’89 I barely had to touch Channel 4; the cedar room carried her. Tonight, Jude’s rushing the chorus fill by half a beat like he’s afraid someone’s gonna yank the plug. Tell him to sit back in the pocket—the wood still remembers how to ring, Peyton. Just get the stage breaker clean first."',
      nextNodeId: null,
    },

    act2_cole_1989_band_reply: {
      id: 'act2_cole_1989_band_reply',
      speaker: 'cole',
      mood: 'vulnerable',
      cameraFocus: 'cole',
      text: '"Elena, Ruthie on hollow-body bass, and Hollis behind a mismatched Ludwig kit—tightest three-piece north of Astoria. After they cut Cedar & Gold in Portland, they came back here and tracked four blazing after-hours cuts straight to two-inch tape. Three weeks later, Julian Cross dangled a regional showcase, stripped Elena’s publishing in the fine print, and locked the master reel inside KPINE’s vault. Ruthie moved up to Bellingham, Hollis went back to crabbing boats, and Elena never touched a Pinehaven stage mic again. That’s the reel Mara went hunting for."',
      nextNodeId: null,
    },

    // -----------------------------------------------------------------------
    // 10. SLOANE AT KPINE BOOTH (Rewind Puzzle B + Fallback Trade)
    // -----------------------------------------------------------------------
    act2_sloane_entry: {
      id: 'act2_sloane_entry',
      speaker: 'sloane',
      mood: 'guarded',
      cameraFocus: 'sloane',
      autoEffects: {
        captureRewindCheckpoint: true,
      },
      text: 'Sloane sits tucked behind a portable mixer and a stack of thick LSAT prep manuals, one oversized studio headphone crooked off her ear. Beneath the desk, a red "ON AIR / REMOTE" LED pulses beside a silver reel case.',
      options: [
        {
          id: 'sloane_opt_already_allies',
          text: '"Still holding down 91.7?"',
          nextNodeId: 'act2_sloane_ally_chat',
          condition: {
            anyOf: [
              { flag: 'flag_act2_got_keycard' },
              { hasItem: 'item_kpine_keycard' },
            ],
          },
        },
        {
          id: 'sloane_opt_approach_desk',
          text: 'Step closer to the KPINE 91.7 remote desk.',
          nextNodeId: 'act2_sloane_desk_branch',
          condition: {
            notFlag: 'flag_act2_got_keycard',
          },
        },
        {
          id: 'sloane_opt_pirate_radio',
          text: '"Why do you keep running 91.7 past midnight when Julian’s breathing down your neck?"',
          nextNodeId: 'act2_sloane_pirate_1',
        },
      ],
    },

    act2_sloane_desk_branch: {
      id: 'act2_sloane_desk_branch',
      speaker: 'sloane',
      mood: 'guarded',
      cameraFocus: 'sloane',
      text: 'Sloane doesn’t look up from her highlighter right away, her jaw tight beneath the coiled headphone cord.',
      options: [
        {
          id: 'sloane_opt_rewind_empathy',
          text: '"Your dad’s wrong about law school, Sloane. You keep this town’s voice alive on 91.7."',
          nextNodeId: 'act2_sloane_empathy_breakthrough',
          isRewindInsight: true,
          consequenceHint: 'Uses what you learned before rewinding to bypass Sloane’s armor.',
          condition: {
            hasClue: 'clue_sloane_law_pressure',
          },
          effects: {
            setFlag: { flag_act2_got_keycard: true },
            addItem: {
              id: 'item_kpine_keycard',
              label: 'KPINE 91.7 Booth Keycard',
              persistsAcrossRewind: true,
            },
            addRewindInsight: 'insight_sloane_armor',
            unlockSketch: 'sketch_sloane_headphones',
            unlockVinyl: 'ghost_on_91_7',
            trustDelta: { sloane: 15 },
            playSfx: 'consequence_chime',
            showConsequence:
              'Sloane lowered her guard and gave you her KPINE 91.7 booth keycard.',
          },
        },
        {
          id: 'sloane_opt_trade_pier4_clue',
          text: '"I heard Julian on his phone—he’s hunting Mara’s Pier 4 tape before midnight."',
          nextNodeId: 'act2_sloane_trade_breakthrough',
          condition: {
            hasClue: 'clue_pier4_tape',
            flag: 'flag_sloane_first_talk_done',
          },
          effects: {
            setFlag: { flag_act2_got_keycard: true },
            addItem: {
              id: 'item_kpine_keycard',
              label: 'KPINE 91.7 Booth Keycard',
              persistsAcrossRewind: true,
            },
            unlockSketch: 'sketch_sloane_headphones',
            unlockVinyl: 'ghost_on_91_7',
            trustDelta: { sloane: 8 },
            playSfx: 'consequence_chime',
            showConsequence:
              "Trading proof of Julian's Pier 4 cover-up earned Sloane's KPINE keycard.",
          },
        },
        {
          id: 'sloane_opt_push_locked_out',
          text: '"Just tell me where you hid Mara’s 91.7 tape, Sloane."',
          nextNodeId: 'act2_sloane_still_prickly',
          condition: {
            flag: 'flag_sloane_first_talk_done',
          },
        },
        {
          id: 'sloane_opt_first_talk',
          text: '"Hey, Sloane. Have you seen anything weird around the 91.7 feed since October?"',
          nextNodeId: 'act2_sloane_first_1',
          condition: {
            notFlag: 'flag_sloane_first_talk_done',
          },
        },
      ],
    },

    act2_sloane_first_1: {
      id: 'act2_sloane_first_1',
      speaker: 'sloane',
      mood: 'angry',
      cameraFocus: 'sloane',
      text: '"Weird? Peyton, you vanish off the coast for a year and waltz back in asking about dead frequencies while I’m sitting here cramming torts so my dad doesn’t cut off my tuition in January!" She slams a highlighter onto the LSAT binder.',
      autoEffects: {
        addClue: 'clue_sloane_law_pressure',
      },
      nextNodeId: 'act2_sloane_first_2',
    },

    act2_sloane_first_2: {
      id: 'act2_sloane_first_2',
      speaker: 'sloane',
      mood: 'guarded',
      cameraFocus: 'sloane',
      text: '"Look, I kept Mara’s pirate 91.7 relay tape locked inside the KPINE booth so Julian’s lawyers couldn’t sanitize dead air into another dead syndication feed—okay? I’m the only reason local four-tracks still hit the ridge repeater after midnight. That’s all you’re getting out of me. Now back off and let me study."',
      autoEffects: {
        addClue: 'clue_sloane_frequency',
        setFlag: { flag_sloane_first_talk_done: true },
      },
      nextNodeId: 'act2_sloane_first_hint',
    },

    act2_sloane_first_hint: {
      id: 'act2_sloane_first_hint',
      speaker: 'peyton',
      mood: 'vulnerable',
      cameraFocus: 'peyton',
      text: 'She’s terrified of failing her dad and burying Mara’s signal for good. If I Rewind [R] right now, I can meet her where she’s actually hurting instead of cornering her—or find hard proof of what Julian’s doing tonight.',
      nextNodeId: null,
    },

    act2_sloane_still_prickly: {
      id: 'act2_sloane_still_prickly',
      speaker: 'sloane',
      mood: 'guarded',
      cameraFocus: 'sloane',
      text: 'Sloane pulls both headphones back over her ears and points at the glass booth divider. "Not unless you’ve got real proof Julian Cross is coming after Mara’s stuff tonight. Otherwise, let me finish this practice section."',
      nextNodeId: null,
    },

    act2_sloane_empathy_breakthrough: {
      id: 'act2_sloane_empathy_breakthrough',
      speaker: 'sloane',
      mood: 'vulnerable',
      cameraFocus: 'sloane',
      text: 'Sloane freezes with one hand hovering over the fader. The defensive frost cracks all at once, and for a second she looks like the girl who used to splice copper wire up the cedar ridge in the rain just to squeeze half a mile more reach out of the graveyard shift. "How did you—nobody here even knows about the ultimatum." She exhales a shaky laugh and slides a laminated magnetic card across the desk. "Take my KPINE booth keycard. Mara’s relay tape and a clean dub of Ghost on 91.7 are hidden behind the dead-air rack—where Cross’s automated scripts can’t scrub them. Don’t let him turn this town into pure static, Peyton."',
      nextNodeId: null,
    },

    act2_sloane_trade_breakthrough: {
      id: 'act2_sloane_trade_breakthrough',
      speaker: 'sloane',
      mood: 'desperate',
      cameraFocus: 'sloane',
      text: 'Sloane’s shoulders drop like someone just pulled a plug on the room. "Pier 4... he actually said that out loud?" She reaches into her hoodie pocket and presses a laminated keycard into Peyton’s palm. "KPINE booth. Mara’s 91.7 relay master is in the second drawer, plus a dub of Ghost on 91.7. If Cross scrubs the pier and swaps the ridge tower to his corporate feed, Pinehaven goes silent for good."',
      nextNodeId: null,
    },

    act2_sloane_ally_chat: {
      id: 'act2_sloane_ally_chat',
      speaker: 'sloane',
      mood: 'warm',
      cameraFocus: 'sloane',
      text: 'Sloane taps her pencil against the desk in time with the room monitor, the red ON AIR lamp glowing across her knuckles. "Booth keycard’s yours, and the 91.7 transmitter is warmed up on manual bypass whenever you’re ready to go up the hill. Give me a reason to push the faders past the red tonight—tear the roof off this place first, okay?"',
      nextNodeId: null,
    },

    act2_sloane_pirate_1: {
      id: 'act2_sloane_pirate_1',
      speaker: 'sloane',
      mood: 'warm',
      cameraFocus: 'sloane',
      text: 'For the first time, Sloane pushes the LSAT binder aside and rests her forearms on the mixer. Her eyes catch the red glow of the remote VU meter. "Because after 1 a.m., Julian’s Seattle relay drops to pre-packaged soft rock from a hard drive in Tacoma. When I flip the manual patch, it’s just five hundred watts, damp salt air, and whatever tape some kid slid under the station door."',
      nextNodeId: 'act2_sloane_pirate_2',
    },

    act2_sloane_pirate_2: {
      id: 'act2_sloane_pirate_2',
      speaker: 'sloane',
      mood: 'vulnerable',
      cameraFocus: 'sloane',
      text: '"Mara and I used to drive out past the jetty with a dashboard scanner just to hear where the signal broke over the surf. Pirate radio isn’t about nostalgia, Peyton—it’s proof to some kid sitting awake on Highway 101 in a rusted pickup that this town still has a pulse Cross can’t buy."',
      nextNodeId: null,
    },

    // -----------------------------------------------------------------------
    // 11. JULIAN CROSS IN VIP CORNER
    // -----------------------------------------------------------------------
    act2_julian_entry: {
      id: 'act2_julian_entry',
      speaker: 'julian',
      mood: 'neutral',
      cameraFocus: 'julian',
      text: 'Julian Cross sits immaculate in the velvet VIP booth, bespoke charcoal wool untouched by the club’s beer haze, a capped Montblanc pen resting beside a thick leather foreclosure folio. He smiles the exact polite, dead-eyed smile executives wear while writing off your life’s work as a quarterly tax deduction.',
      options: [
        {
          id: 'julian_opt_after_exposed',
          text: '"Still enjoying the show, Julian?"',
          nextNodeId: 'act2_julian_exposed_reaction',
          condition: {
            choiceEquals: { choiceId: 'choice_act2_open_mic', value: 'expose_julian_live' },
          },
        },
        {
          id: 'julian_opt_pier4',
          text: '"Funny hearing you talk about a tape in Mara’s van at Pier 4."',
          nextNodeId: 'act2_julian_pier4_threat',
          condition: {
            hasClue: 'clue_pier4_tape',
            notFlag: 'flag_act2_choice_made',
          },
        },
        {
          id: 'julian_opt_elena',
          text: '"Stay away from Cole’s club and stay away from my mother’s catalog."',
          nextNodeId: 'act2_julian_elena_reply',
        },
        {
          id: 'julian_opt_business',
          text: '"Why does a regional syndicate care about a dying club in Pinehaven?"',
          nextNodeId: 'act2_julian_business_reply',
        },
      ],
    },

    act2_julian_exposed_reaction: {
      id: 'act2_julian_exposed_reaction',
      speaker: 'julian',
      mood: 'angry',
      cameraFocus: 'julian',
      text: 'His polite smile doesn’t move a millimeter, though his thumb clicks the Montblanc once—sharp as a latch dropping. "A charming little tantrum, Peyton. Unfortunately, applause from thirty broke townies doesn’t clear a municipal tax lien or pass an electrical fire-marshal inspection."',
      nextNodeId: 'act2_julian_exposed_2',
    },

    act2_julian_exposed_2: {
      id: 'act2_julian_exposed_2',
      speaker: 'julian',
      mood: 'angry',
      cameraFocus: 'julian',
      text: '"By Monday at noon, Cole’s liquor license will be suspended pending code review, and the city will auction this lot to my holding company before the smoke clears. As for Pier 4—by the time you walk down that alley, there won’t be a single inch of magnetic tape left to prove Mara Vance ever stood on this stage."',
      nextNodeId: null,
    },

    act2_julian_pier4_threat: {
      id: 'act2_julian_pier4_threat',
      speaker: 'julian',
      mood: 'guarded',
      cameraFocus: 'julian',
      text: 'Julian tilts his head, studying Peyton the way an appraiser eyes water-damaged timber. "Be very careful which ghosts you salvage in the rain, Miss Vance. Mara broke into a federally licensed broadcast archive and mistook sentimentality for leverage."',
      nextNodeId: 'act2_julian_pier4_2',
    },

    act2_julian_pier4_2: {
      id: 'act2_julian_pier4_2',
      speaker: 'julian',
      mood: 'guarded',
      cameraFocus: 'julian',
      text: '"Nobody ever wins a lawsuit against a regional syndicate, and nobody wins a fight against static. Stay off Pier 4 tonight, or I’ll have my attorneys audit your mother’s estate lien right alongside Cole’s bar. Some memories are far cheaper to bury."',
      nextNodeId: null,
    },

    act2_julian_elena_reply: {
      id: 'act2_julian_elena_reply',
      speaker: 'julian',
      mood: 'neutral',
      cameraFocus: 'julian',
      text: '"Elena Mercer had a remarkable ear—and zero instinct for asset preservation." Julian smooths his cuff links without looking up from his ledger. "Thirty years ago she refused to sign a standard master buyout, so the market moved on without her and let her fade out in a coastal clinic."',
      nextNodeId: 'act2_julian_elena_2',
    },

    act2_julian_elena_2: {
      id: 'act2_julian_elena_2',
      speaker: 'julian',
      mood: 'guarded',
      cameraFocus: 'julian',
      text: '"Pinehaven owes her thirty years of silence, Peyton. Deliver the unmastered B-side reel she hid, and Cole keeps his little cedar box for another quarter. Keep playing martyr like your mother did, and every room like this from here to Astoria gets converted into climate-controlled storage by spring."',
      nextNodeId: null,
    },

    act2_julian_business_reply: {
      id: 'act2_julian_business_reply',
      speaker: 'julian',
      mood: 'neutral',
      cameraFocus: 'julian',
      text: '"Don’t flatter a damp bar with sentiment, Peyton. I don’t want the beer taps or the sticky floors—I want clean compliance across the ridge." He taps the leather folio once.',
      nextNodeId: 'act2_julian_business_2',
    },

    act2_julian_business_2: {
      id: 'act2_julian_business_2',
      speaker: 'julian',
      mood: 'guarded',
      cameraFocus: 'julian',
      text: '"Uninsured venues breed unlicensed broadcasts, and unlicensed broadcasts resurrect old publishing liabilities I already bought and closed in 1989. Once The Static Room goes dark and KPINE switches fully to automated Seattle syndication, nobody in Pinehaven will ever accidentally air an unapproved memory again."',
      nextNodeId: null,
    },

    // -----------------------------------------------------------------------
    // 12. JUDE BACKSTAGE (Reacts to Act 1 Choice + Fuse Box + Routes to Choice #2)
    // -----------------------------------------------------------------------
    act2_jude_entry: {
      id: 'act2_jude_entry',
      speaker: 'jude',
      mood: 'neutral',
      cameraFocus: 'jude',
      text: 'Jude leans against a stack of flight cases in the greenroom doorway, taping a split knuckle with white athletic tape while keeping one eye on the stage curtain.',
      options: [
        {
          id: 'jude_opt_route_post_gig',
          text: '"The crowd’s still roaring—we’ve got the mic right now, Jude."',
          nextNodeId: 'act2_post_gig_mic',
          condition: {
            anyOf: [
              { flag: 'flag_act2_gig_done' },
              { flag: 'minigame_live_gig_completed' },
            ],
            notFlag: 'flag_act2_choice_made',
          },
        },
        {
          id: 'jude_opt_after_choice',
          text: '"Ready to head down to Pinehaven Pier?"',
          nextNodeId: 'act2_jude_after_choice',
          condition: { flag: 'flag_act2_choice_made' },
        },
        {
          id: 'jude_opt_fuse_ready',
          text: '"Stage power’s clean now. Let’s take the rig."',
          nextNodeId: 'act2_jude_ready_for_stage',
          condition: {
            flag: 'flag_act2_fuse_disarmed',
            notFlag: 'flag_act2_gig_done',
          },
        },
        {
          id: 'jude_opt_act1_covered',
          text: '"Hey. Still breathing after the driveway?"',
          nextNodeId: 'act2_jude_covered_reply',
          condition: {
            notFlag: 'flag_act2_gig_done',
            anyOf: [
              { choiceEquals: { choiceId: 'choice_act1_jude_debt', value: 'cover_for_jude' } },
              { choiceEquals: { choiceId: 'choice_act1_jude_debt', value: 'cover_jude' } },
            ],
          },
        },
        {
          id: 'jude_opt_act1_truth',
          text: '"Are we good enough to share a stage tonight after earlier?"',
          nextNodeId: 'act2_jude_truth_reply',
          condition: {
            notFlag: 'flag_act2_gig_done',
            choiceEquals: { choiceId: 'choice_act1_jude_debt', value: 'force_the_truth' },
          },
        },
        {
          id: 'jude_opt_general_prep',
          text: '"How’s the room looking out front?"',
          nextNodeId: 'act2_jude_general_reply',
          condition: { notFlag: 'flag_act2_gig_done' },
        },
      ],
    },

    act2_jude_covered_reply: {
      id: 'act2_jude_covered_reply',
      speaker: 'jude',
      mood: 'warm',
      cameraFocus: 'jude',
      text: '"Barely. Look—thanks for covering for me about Tidewater Pawn. I didn’t forget." Jude taps the tape around his fingers. "Julian’s sitting out there like he already owns the floorboards, so let’s make sure the stage rig won’t eat us alive and give him a show he didn’t pay for."',
      nextNodeId: null,
    },

    act2_jude_truth_reply: {
      id: 'act2_jude_truth_reply',
      speaker: 'jude',
      mood: 'guarded',
      cameraFocus: 'jude',
      text: '"I’m pissed at how you pushed me in the driveway, P. Not gonna fake it." Jude stares at the floor for a beat, then sighs. "But we’ve played through worse than an argument. Fix whatever’s humming in the stage rig and I’ll still keep the backbeat behind you."',
      nextNodeId: null,
    },

    act2_jude_general_reply: {
      id: 'act2_jude_general_reply',
      speaker: 'jude',
      mood: 'neutral',
      cameraFocus: 'jude',
      text: '"Packed elbow to elbow, and Cross has two guys watching the wings. Check the stage rig when you’re ready—just watch the power back here, something smells hot."',
      nextNodeId: null,
    },

    act2_jude_ready_for_stage: {
      id: 'act2_jude_ready_for_stage',
      speaker: 'jude',
      mood: 'warm',
      cameraFocus: 'jude',
      text: '"Good—then stop pacing back here and go hit the Stage Rig hotspot. On three, just like high school."',
      nextNodeId: null,
    },

    act2_jude_after_choice: {
      id: 'act2_jude_after_choice',
      speaker: 'jude',
      mood: 'desperate',
      cameraFocus: 'jude',
      text: '"Storm’s rolling in off the breakwater. Whatever Cross’s boys are doing to Mara’s van out on Pinehaven Pier, they’re doing it right now. Use the back alley exit when you’re ready—I’ve got the flashlight."',
      nextNodeId: null,
    },

    // -----------------------------------------------------------------------
    // MAJOR CHOICE #2: POST-GIG OPEN MIC (choice_act2_open_mic)
    // -----------------------------------------------------------------------
    act2_post_gig_mic: {
      id: 'act2_post_gig_mic',
      speaker: 'peyton',
      mood: 'desperate',
      cameraFocus: 'peyton',
      text: 'The last chord collapses into glorious, howling feedback. Every face in The Static Room is tilted toward the stage—Cole frozen behind the taps, Sloane leaning out of the KPINE booth with her mic live, and Julian Cross watching coolly from the VIP corner. The PA mic hums inches from my mouth.',
      options: [
        {
          id: 'expose_julian_live',
          text: 'Expose Julian Cross live over the PA—call out his buyout blackmail and Mara’s missing tape.',
          nextNodeId: 'act2_post_gig_expose_node',
          isMajorChoice: true,
          consequenceHint:
            'Sloane respects your nerve (+10), Julian becomes an open enemy (-25).',
          effects: {
            recordMajorChoice: {
              choiceId: 'choice_act2_open_mic',
              optionId: 'expose_julian_live',
              title: 'Exposed Julian on the Open Mic',
              summary:
                "Peyton called out Julian Cross's buyout blackmail and Mara's missing tape over The Static Room PA.",
            },
            trustDelta: { sloane: 10, julian: -25 },
            setFlag: { flag_act2_choice_made: true, act2_completed: true },
            unlockJournal: 'journal_act2_gig_aftermath',
            playSfx: 'consequence_chime',
            showConsequence:
              'You exposed Julian Cross live over the PA in front of all of Pinehaven.',
            setObjective:
              "Get to Pinehaven Pier before Julian's crew scrubs Mara's van.",
          },
        },
        {
          id: 'protect_the_club',
          text: 'Bite your tongue, dedicate the song to Mara, and protect Cole’s liquor license for one more week.',
          nextNodeId: 'act2_post_gig_protect_node',
          isMajorChoice: true,
          consequenceHint:
            'Cole (+15) and Jude (+5) keep the club alive, leaving Julian unexposed.',
          effects: {
            recordMajorChoice: {
              choiceId: 'choice_act2_open_mic',
              optionId: 'protect_the_club',
              title: 'Protected The Static Room',
              summary:
                "Peyton dedicated the set to Mara and kept Cole's doors open one more week.",
            },
            trustDelta: { cole: 15, jude: 5 },
            setFlag: { flag_act2_choice_made: true, act2_completed: true },
            unlockJournal: 'journal_act2_gig_aftermath',
            playSfx: 'consequence_chime',
            showConsequence:
              "You dedicated the set to Mara and kept Cole's club doors open one more week.",
            setObjective:
              "Meet Jude out at Pinehaven Pier to search Mara's van.",
          },
        },
      ],
    },

    act2_post_gig_expose_node: {
      id: 'act2_post_gig_expose_node',
      speaker: 'peyton',
      mood: 'angry',
      cameraFocus: 'peyton',
      text: '"Before anybody claps—ask the guy in the thousand-dollar coat in the corner why he tried to blow our stage power tonight, why he’s starving out Cole’s tax note, and what his boys are trying to scrub out of Mara Vance’s van down at Pier 4!" Across the room, Sloane pumps her fist inside the booth while Julian snaps his phone open and stalks toward the door.',
      nextNodeId: null,
    },

    act2_post_gig_protect_node: {
      id: 'act2_post_gig_protect_node',
      speaker: 'peyton',
      mood: 'vulnerable',
      cameraFocus: 'peyton',
      text: 'I grip the cold mic stand until my knuckles ache, looking straight at Cole behind the bar. "This room kept all of us alive when we didn’t have anywhere else to plug in. That one was for Mara Vance—don’t let the lights go out on Friday." Cole exhales in relief, and Jude grabs my shoulder as we slip backstage before Julian makes a scene.',
      nextNodeId: null,
    },

    // -----------------------------------------------------------------------
    // 13. EXIT TO ACT 3 (Pinehaven Pier)
    // -----------------------------------------------------------------------
    act2_exit_pier_start: {
      id: 'act2_exit_pier_start',
      speaker: 'peyton',
      mood: 'desperate',
      cameraFocus: 'wide',
      text: 'Cold coastal rain hammers the corrugated awning above the load-in alley. Through the wet mist, the harbor foghorn groans down near Pier 4 where Mara’s old blue Econoline has been waiting for someone brave enough to open the sliding door.',
      autoEffects: {
        playSfx: 'footstep',
        advanceToAct: 3,
      },
      nextNodeId: null,
    },
  },
};

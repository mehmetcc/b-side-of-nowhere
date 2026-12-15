import type { ActScript } from '../../types';

export const act4Script: ActScript = {
  act: 4,
  title: 'Needle in the Red',
  subtitle: 'KPINE 91.7 FM & The Red-Safelit Darkroom Vault',
  epigraph:
    'Every song they told you was lost is just sitting in somebody else’s darkroom, waiting for a spark.',
  initialObjective:
    'Search the KPINE 91.7 FM studio, talk to Sloane, and find a way into Julian’s steel vinyl vault.',
  defaultTrack: 'needle_in_the_red',

  momentOfCalm: {
    id: 'calm_act4_booth',
    title: 'Red Safelight & Dead Air',
    trackId: 'needle_in_the_red',
    durationSeconds: 26,
    lines: [
      'You drop onto the cracked vinyl studio stool and let the heavy acoustic foam swallow the noise in your head. Under the red safelight, your knuckles look bruised even where they aren’t—like you’ve been developing yourself in chemical bath too long.',
      'Beyond the double-paned booth glass, rain lashes the Pinehaven bluffs in horizontal silver sheets. The 91.7 FM exciter rack hums a steady sixty-cycle B-flat, patient as an idling engine waiting for someone brave enough to drop the clutch.',
      'Your thumb finds the ridge of Mom’s Walkman inside your jacket pocket. The metal casing is warm from too many rewinds, faintly metallic against your palm, like a guitar string right before it snaps.',
      'In the next room, spools of magnetic tape sit locked in steel cans—half the broken-hearted kids who ever plugged a Telecaster into a damp garage amp in this town, cataloged and filed under somebody else’s signature.',
      'You breathe in the smell of ozone, old cardboard sleeves, and darkroom fixer. For twenty-six seconds, nobody leaves, nobody bargains, and the needle hovers just below the red—still yours to push.',
    ],
  },

  hotspots: {
    act4_mixing_console: {
      id: 'act4_mixing_console',
      label: 'KPINE 91.7 FM On-Air Console',
      action: 'USE',
      dialogueStartNodeId: 'console_start',
    },
    act4_on_air_sign: {
      id: 'act4_on_air_sign',
      label: 'Buzzing Crimson ON AIR Box',
      action: 'LOOK',
      dialogueStartNodeId: 'on_air_sign_start',
    },
    act4_sloane_notes: {
      id: 'act4_sloane_notes',
      label: "Sloane's Frequency & Transmitter Schematic",
      action: 'LOOK',
      dialogueStartNodeId: 'sloane_notes_start',
    },
    act4_darkroom_photos: {
      id: 'act4_darkroom_photos',
      label: 'Red-Safelit Hanging Contact Sheets',
      action: 'LOOK',
      dialogueStartNodeId: 'darkroom_photos_start',
    },
    act4_master_racks: {
      id: 'act4_master_racks',
      label: 'Confiscated Local Band Master Reels',
      action: 'LOOK',
      dialogueStartNodeId: 'master_racks_start',
    },
    act4_julian_contracts: {
      id: 'act4_julian_contracts',
      label: "Julian Cross's Buyout & NDA Folder",
      action: 'LOOK',
      dialogueStartNodeId: 'julian_contracts_start',
    },
    act4_mom_reel: {
      id: 'act4_mom_reel',
      label: "Elena & Mara's Hidden B-Side Demo Reel",
      action: 'USE',
      dialogueStartNodeId: 'mom_reel_start',
    },
    act4_vault_keypad: {
      id: 'act4_vault_keypad',
      label: 'Steel Vinyl Vault Keypad',
      action: 'USE',
      dialogueStartNodeId: 'vault_keypad_start',
    },
    act4_booth_calm: {
      id: 'act4_booth_calm',
      label: 'Soundproof Booth Stool',
      action: 'SIT',
      dialogueStartNodeId: 'booth_calm_start',
      isMomentOfCalm: true,
      momentOfCalmId: 'calm_act4_booth',
      oneShotFlag: 'flag_act4_calm_booth_done',
    },
    act4_sloane_studio: {
      id: 'act4_sloane_studio',
      label: 'Sloane at the Studio Desk',
      action: 'TALK',
      dialogueStartNodeId: 'sloane_studio_start',
    },
    act4_julian_confront: {
      id: 'act4_julian_confront',
      label: 'Julian Cross in the Darkroom',
      action: 'TALK',
      dialogueStartNodeId: 'julian_confront_start',
    },
    act4_exit_memory: {
      id: 'act4_exit_memory',
      label: 'Stairwell to the Transmitter Rooftop',
      action: 'USE',
      dialogueStartNodeId: 'exit_memory_start',
      condition: { flag: 'flag_act4_ready_for_finale' },
      isExitToNextAct: true,
    },
  },

  dialogues: {
    // -------------------------------------------------------------------------
    // 1. act4_mixing_console
    // -------------------------------------------------------------------------
    console_start: {
      id: 'console_start',
      speaker: 'peyton',
      mood: 'guarded',
      cameraFocus: 'hotspot',
      text: 'The sixteen-channel broadcast board smells like hot dust and stale espresso. Channel four runs straight into the Studer quarter-inch reel deck beside the window—its capstan idling, threaded with blank leader tape.',
      options: [
        {
          id: 'console_opt_empty',
          text: 'Check the empty Studer reel deck and VU meters.',
          nextNodeId: 'console_no_master',
          condition: { notFlag: 'flag_act4_has_master' },
        },
        {
          id: 'console_opt_deck',
          text: 'Step up to the Studer quarter-inch reel deck.',
          nextNodeId: 'console_deck_check',
          condition: {
            flag: 'flag_act4_has_master',
            notFlag: 'flag_act4_ready_for_finale',
          },
        },
        {
          id: 'console_opt_live',
          text: 'Watch the VU needles slam into the red.',
          nextNodeId: 'console_broadcasting_live',
          condition: { flag: 'flag_act4_on_air_live' },
        },
        {
          id: 'console_opt_bargain',
          text: 'Look at the unthreaded Studer deck.',
          nextNodeId: 'console_bargain_aftermath',
          condition: { flag: 'flag_act4_devils_bargain' },
        },
      ],
    },

    console_no_master: {
      id: 'console_no_master',
      speaker: 'peyton',
      mood: 'neutral',
      cameraFocus: 'hotspot',
      text: 'The VU needles sit dead at minus infinity, shivering only when thunder rolls off the headland. Until I pull Mom and Mara’s reel out of that steel vault, this whole console is just an expensive paperweight.',
      nextNodeId: null,
    },

    console_deck_check: {
      id: 'console_deck_check',
      speaker: 'peyton',
      mood: 'guarded',
      cameraFocus: 'hotspot',
      text: 'You rest your fingertips on the brushed aluminum face of the Studer deck, listening to the steady sixty-cycle hum beneath the booth glass.',
      options: [
        {
          id: 'console_deck_opt_cue',
          text: "Thread Elena & Mara's B-side master onto the Studer deck.",
          nextNodeId: 'console_cue_master',
          condition: { notFlag: 'flag_act4_reel_cued' },
          effects: {
            setFlag: { flag_act4_reel_cued: true },
            playSfx: 'tape_splice',
            trustDelta: { sloane: 4 },
            setObjective:
              'The B-side reel is cued on Channel 4. Confront Julian Cross in the darkroom.',
          },
        },
        {
          id: 'console_deck_opt_cued',
          text: 'Check the cued B-side reel on standby.',
          nextNodeId: 'console_cued_standby',
          condition: { flag: 'flag_act4_reel_cued' },
        },
      ],
    },

    console_cue_master: {
      id: 'console_cue_master',
      speaker: 'narrator',
      mood: 'warm',
      cameraFocus: 'hotspot',
      text: 'You lift the heavy aluminum flange onto the supply spindle, guide the oxide ribbon past the pinch roller, and lock the take-up reel with a practiced quarter-turn. Behind the glass, Sloane taps the mute-bypass LED once in quiet approval.',
      nextNodeId: 'console_cue_master_peyton',
    },

    console_cue_master_peyton: {
      id: 'console_cue_master_peyton',
      speaker: 'peyton',
      mood: 'desperate',
      cameraFocus: 'peyton',
      text: 'It’s cued on Channel 4—zeroed right at the first downbeat. One fader push and every porch radio from the cannery to Highway 101 hears what Julian tried to lock in a box. Now I just have to walk into that darkroom and survive him.',
      nextNodeId: null,
    },

    console_cued_standby: {
      id: 'console_cued_standby',
      speaker: 'peyton',
      mood: 'guarded',
      cameraFocus: 'hotspot',
      text: 'The B-side reel sits poised on the capstan, oxide side in, waiting for the fader to slide up. Julian is waiting in the darkroom behind me—he won’t let me throw that switch without a fight.',
      nextNodeId: null,
    },

    console_broadcasting_live: {
      id: 'console_broadcasting_live',
      speaker: 'peyton',
      mood: 'warm',
      cameraFocus: 'hotspot',
      text: 'Both analog needles are kissing +3 dB, glowing amber in the dark. Mom’s twelve-string rings clean through the hiss while Mara’s vocal harmony catches on the chorus like lightning in wet cedar. Let them try to erase this now.',
      nextNodeId: null,
    },

    console_bargain_aftermath: {
      id: 'console_bargain_aftermath',
      speaker: 'peyton',
      mood: 'vulnerable',
      cameraFocus: 'hotspot',
      text: 'The Studer reels sit bare and unspooled again. Channel 4’s fader is pulled all the way down to zero, like a flatline. Cole keeps his club and Jude keeps his freedom, and all it cost was the last living piece of Mom and Mara.',
      nextNodeId: null,
    },

    // -------------------------------------------------------------------------
    // 2. act4_on_air_sign
    // -------------------------------------------------------------------------
    on_air_sign_start: {
      id: 'on_air_sign_start',
      speaker: 'peyton',
      mood: 'neutral',
      cameraFocus: 'hotspot',
      text: 'Above the booth bulkhead, the crimson ON AIR box buzzes like a trapped hornet behind cracked milk glass.',
      options: [
        {
          id: 'on_air_opt_idle',
          text: 'Listen to the carrier hum.',
          nextNodeId: 'on_air_idle',
          condition: { notFlag: 'flag_act4_on_air_live' },
        },
        {
          id: 'on_air_opt_live',
          text: 'Stare up at the burning red letters.',
          nextNodeId: 'on_air_burning',
          condition: { flag: 'flag_act4_on_air_live' },
        },
      ],
    },

    on_air_idle: {
      id: 'on_air_idle',
      speaker: 'peyton',
      mood: 'guarded',
      cameraFocus: 'hotspot',
      text: 'Right now it’s running on dead-air automation—Julian’s pre-packaged classic rock feed filling the coast with safe, sterilized ghosts. Somewhere up on the roof, the tower is begging for something real to chew on.',
      nextNodeId: null,
    },

    on_air_burning: {
      id: 'on_air_burning',
      speaker: 'peyton',
      mood: 'warm',
      cameraFocus: 'hotspot',
      text: 'The red glass blazes across the wet booth window, painting the rain outside like a darkroom print coming to life. Fifty thousand watts of Pinehaven static, finally telling the truth.',
      nextNodeId: null,
    },

    // -------------------------------------------------------------------------
    // 3. act4_sloane_notes
    // -------------------------------------------------------------------------
    sloane_notes_start: {
      id: 'sloane_notes_start',
      speaker: 'peyton',
      mood: 'neutral',
      cameraFocus: 'hotspot',
      autoEffects: {
        unlockJournal: 'journal_act4_red_darkroom',
        playSfx: 'page_turn',
      },
      text: 'Taped beside the patch bay is a hand-drawn schematic in Sloane’s tight architectural ink: 91.7 FM exciter routing, rooftop antenna feedline, and a red-circled toggle labeled "BOOTH MIC HARD-BYPASS."',
      nextNodeId: 'sloane_notes_2',
    },

    sloane_notes_2: {
      id: 'sloane_notes_2',
      speaker: 'peyton',
      mood: 'guarded',
      cameraFocus: 'peyton',
      text: 'Sloane scribbled in the margin: "Julian thinks the darkroom talkback mic only feeds my headphones. Flip Patch 7B and it routes straight past the limiter onto the carrier." Leave it to Sloane to wire a trapdoor into her own desk.',
      nextNodeId: null,
    },

    // -------------------------------------------------------------------------
    // 4. act4_darkroom_photos
    // -------------------------------------------------------------------------
    darkroom_photos_start: {
      id: 'darkroom_photos_start',
      speaker: 'narrator',
      mood: 'ghostly',
      cameraFocus: 'hotspot',
      autoEffects: {
        addClue: 'clue_elena_mara_session',
        setFlag: { flag_act4_has_elena_mara_clue: true },
        unlockSketch: 'sketch_red_darkroom',
        playSfx: 'ink_click',
        trustDelta: { mara: 4, elena: 4 },
      },
      text: 'Clotheslined across the darkroom alcove under the crimson safelight hang three long strips of 35mm contact sheets. You pull a jeweler’s loupe closer—and your stomach drops through the floorboards.',
      nextNodeId: 'darkroom_photos_2',
    },

    darkroom_photos_2: {
      id: 'darkroom_photos_2',
      speaker: 'peyton',
      mood: 'vulnerable',
      cameraFocus: 'peyton',
      text: 'That’s Mom at the mixing board—the faded flannel she wore the last autumn before she got sick. And leaning right over her shoulder, grinning with a grease pencil clamped between her teeth... that’s Mara.',
      nextNodeId: 'darkroom_photos_3',
    },

    darkroom_photos_3: {
      id: 'darkroom_photos_3',
      speaker: 'peyton',
      mood: 'desperate',
      cameraFocus: 'hotspot',
      text: 'Not from when we were kids—the date stamp on the corner reads two weeks before Mom passed. Mara was coming here behind my back, cutting a secret B-side session with Mom in Julian’s booth. Why didn’t either of them tell me?',
      nextNodeId: 'darkroom_photos_4',
    },

    darkroom_photos_4: {
      id: 'darkroom_photos_4',
      speaker: 'peyton',
      mood: 'angry',
      cameraFocus: 'peyton',
      text: 'Wait—look at the bottom frame. Julian’s hand is on the studio door latch, and Mara is shoving a reel into the vault behind Mom’s back. She wasn’t hiding it from me. They were hiding it from him.',
      nextNodeId: null,
    },

    // -------------------------------------------------------------------------
    // 5. act4_master_racks
    // -------------------------------------------------------------------------
    master_racks_start: {
      id: 'master_racks_start',
      speaker: 'peyton',
      mood: 'angry',
      cameraFocus: 'hotspot',
      autoEffects: {
        setFlag: { flag_act4_saw_master_racks: true },
        trustDelta: { julian: -4 },
      },
      text: 'Floor-to-ceiling steel racks line the back wall, crammed with rust-colored tape boxes: Harbor & Pine, Static Choir, Glass Marigold, Night Ferry. Half the bands who ever played The Static Room are sitting in here like pinned moths.',
      nextNodeId: 'master_racks_2',
    },

    master_racks_2: {
      id: 'master_racks_2',
      speaker: 'peyton',
      mood: 'guarded',
      cameraFocus: 'peyton',
      text: 'Every label has a neat corporate bar-code sticker slapped right over the hand-lettered Sharpie. Julian didn’t save Pinehaven’s music scene—he waited until these kids couldn’t make rent, bought their masters for pennies, and locked the shelf.',
      nextNodeId: null,
    },

    // -------------------------------------------------------------------------
    // 6. act4_julian_contracts
    // -------------------------------------------------------------------------
    julian_contracts_start: {
      id: 'julian_contracts_start',
      speaker: 'peyton',
      mood: 'guarded',
      cameraFocus: 'hotspot',
      autoEffects: {
        addClue: 'clue_buyout_blackmail',
        setFlag: { flag_act4_has_blackmail_clue: true },
        playSfx: 'page_turn',
      },
      text: 'A leather accordion folder sits half-buried behind Julian’s enlarger trays, stamped "PINEHAVEN SYNDICATE — PERPETUAL ASSIGNMENT." Inside are unsigned release forms, overdue promissory notes, and a clipped copy of The Static Room’s commercial lease.',
      nextNodeId: 'julian_contracts_2',
    },

    julian_contracts_2: {
      id: 'julian_contracts_2',
      speaker: 'peyton',
      mood: 'angry',
      cameraFocus: 'peyton',
      text: 'Look at these clauses—Julian forged the filing dates on three local buyouts, and he never paid the statutory royalties on Mom’s 1989 pressing either. He’s holding Cole’s club lease and Jude’s old pawn ticket like loaded pistols to keep everybody quiet.',
      nextNodeId: null,
    },

    // -------------------------------------------------------------------------
    // 7. act4_mom_reel
    // -------------------------------------------------------------------------
    mom_reel_start: {
      id: 'mom_reel_start',
      speaker: 'peyton',
      mood: 'guarded',
      cameraFocus: 'hotspot',
      text: 'Inside the heavy steel vault rests a shelf wrapped in acoustic velvet. One unassuming cardboard tape box sits apart from the bar-coded corporate rows, held shut by faded blue painter’s tape.',
      options: [
        {
          id: 'mom_reel_opt_locked',
          text: 'Peer through the reinforced vault grille.',
          nextNodeId: 'mom_reel_locked',
          condition: { notFlag: 'flag_act4_vault_open' },
        },
        {
          id: 'mom_reel_opt_take',
          text: 'Lift the B-side master box from the open vault.',
          nextNodeId: 'mom_reel_found',
          condition: {
            flag: 'flag_act4_vault_open',
            notFlag: 'flag_act4_has_master',
          },
          effects: {
            setFlag: { flag_act4_has_master: true },
            unlockVinyl: 'needle_in_the_red',
            unlockSketch: 'sketch_cassette_ribbons',
            unlockJournal: 'journal_act4_elenas_song',
            playSfx: 'walkman_click',
            trustDelta: { elena: 5, mara: 5 },
            setObjective:
              'Cue the B-side reel at the mixing console or confront Julian Cross in the darkroom.',
          },
        },
        {
          id: 'mom_reel_opt_taken',
          text: 'Look at the empty velvet cradle inside the vault.',
          nextNodeId: 'mom_reel_already_taken',
          condition: { flag: 'flag_act4_has_master' },
        },
      ],
    },

    mom_reel_locked: {
      id: 'mom_reel_locked',
      speaker: 'peyton',
      mood: 'desperate',
      cameraFocus: 'hotspot',
      text: 'Even through the wire mesh I’d recognize Mom’s slanted cursive anywhere: "CEDAR & GOLD (SIDE B) — FOR PEYTON, WHEN SHE STOPS RUNNING." Underneath it, in Mara’s crooked block print: "NO FADE OUT." I have to crack that keypad.',
      nextNodeId: null,
    },

    mom_reel_found: {
      id: 'mom_reel_found',
      speaker: 'narrator',
      mood: 'warm',
      cameraFocus: 'hotspot',
      text: 'The cardboard box feels impossibly light and unbearably heavy at once. Inside, coiled around an anodized silver hub, rests a quarter-inch master tape spliced with bright white leader—two handwritings sharing one track sheet.',
      nextNodeId: 'mom_reel_found_2',
    },

    mom_reel_found_2: {
      id: 'mom_reel_found_2',
      speaker: 'peyton',
      mood: 'vulnerable',
      cameraFocus: 'peyton',
      text: 'Mom’s rhythm track on channels one and two. Mara’s voice and overdrive guitar punched onto three and four—recorded over the exact same chords the night before Mara vanished. They built this together like a flare aimed straight at me.',
      nextNodeId: 'mom_reel_found_3',
    },

    mom_reel_found_3: {
      id: 'mom_reel_found_3',
      speaker: 'peyton',
      mood: 'guarded',
      cameraFocus: 'peyton',
      text: 'I tuck the master reel tight against my jacket. I can cue it on Sloane’s console right now—or take it straight into the darkroom and make Julian answer for every lock on this shelf.',
      nextNodeId: null,
    },

    mom_reel_already_taken: {
      id: 'mom_reel_already_taken',
      speaker: 'peyton',
      mood: 'neutral',
      cameraFocus: 'hotspot',
      text: 'The velvet cradle sits empty under the safelight, holding nothing now except a ring of cedar dust and the ghost of blue tape.',
      nextNodeId: null,
    },

    // -------------------------------------------------------------------------
    // 8. act4_vault_keypad
    // -------------------------------------------------------------------------
    vault_keypad_start: {
      id: 'vault_keypad_start',
      speaker: 'peyton',
      mood: 'guarded',
      cameraFocus: 'hotspot',
      text: 'A brushed-steel keypad guards the vault door, its tiny red LED pulsing steady against the darkroom gloom.',
      options: [
        {
          id: 'vault_opt_mara_code',
          text: "Enter the pressing date Mara left on the 4-track (09-17-89).",
          nextNodeId: 'vault_opened_code',
          condition: {
            notFlag: 'flag_act4_vault_open',
            hasClue: 'clue_vault_code',
          },
          effects: {
            setFlag: { flag_act4_vault_open: true },
            playSfx: 'ink_click',
            setObjective:
              "Reach inside the open vault and retrieve Elena & Mara's B-side master reel.",
          },
        },
        {
          id: 'vault_opt_sloane_override',
          text: "Punch in Sloane's engineering maintenance override.",
          nextNodeId: 'vault_opened_override',
          condition: {
            notFlag: 'flag_act4_vault_open',
            hasClue: 'clue_sloane_vault_override',
          },
          effects: {
            setFlag: { flag_act4_vault_open: true },
            playSfx: 'amp_spark',
            setObjective:
              "Reach inside the open vault and retrieve Elena & Mara's B-side master reel.",
          },
        },
        {
          id: 'vault_opt_no_code',
          text: 'Test the keypad handle and inspect the lock.',
          nextNodeId: 'vault_locked_hint',
          condition: {
            notFlag: 'flag_act4_vault_open',
          },
        },
        {
          id: 'vault_opt_already_open',
          text: 'Check the unlatched steel vault door.',
          nextNodeId: 'vault_already_open',
          condition: { flag: 'flag_act4_vault_open' },
        },
      ],
    },

    vault_opened_code: {
      id: 'vault_opened_code',
      speaker: 'narrator',
      mood: 'warm',
      cameraFocus: 'hotspot',
      text: '0-9-1-7-8-9. September seventeenth, eighty-nine—the night Elena and Mara pressed the real record. The keypad chirps twice in green, a heavy solenoid clunks deep inside the steel frame, and the vault door swings open an inch on oiled hinges.',
      nextNodeId: null,
    },

    vault_opened_override: {
      id: 'vault_opened_override',
      speaker: 'narrator',
      mood: 'warm',
      cameraFocus: 'hotspot',
      text: 'You tap in Sloane’s six-digit engineering service sequence and hold pound until the red LED stutters emerald. With a metallic groan, the bolt retracts and cold cedar-scented air spills out of the dark vault.',
      nextNodeId: null,
    },

    vault_locked_hint: {
      id: 'vault_locked_hint',
      speaker: 'peyton',
      mood: 'guarded',
      cameraFocus: 'peyton',
      text: 'Solid steel, deadbolted flush to the cinderblock. Guessing four digits by hand will lock the alarm relay—Sloane works this console every night; she has to know an engineering override.',
      nextNodeId: null,
    },

    vault_already_open: {
      id: 'vault_already_open',
      speaker: 'peyton',
      mood: 'neutral',
      cameraFocus: 'hotspot',
      text: 'The vault door stands ajar, catching the crimson safelight along its brushed-steel edge.',
      nextNodeId: null,
    },

    // -------------------------------------------------------------------------
    // 9. act4_booth_calm
    // -------------------------------------------------------------------------
    booth_calm_start: {
      id: 'booth_calm_start',
      speaker: 'peyton',
      mood: 'vulnerable',
      cameraFocus: 'peyton',
      text: 'The padded stool creaks beneath you as you lean your forehead briefly against the cool acoustic glass. Rain beads down the outside pane while the 91.7 carrier hums through your boots, steady as a heartbeat.',
      nextNodeId: null,
    },

    // -------------------------------------------------------------------------
    // 10. act4_sloane_studio
    // -------------------------------------------------------------------------
    sloane_studio_start: {
      id: 'sloane_studio_start',
      speaker: 'sloane',
      mood: 'guarded',
      cameraFocus: 'sloane',
      text: 'Sloane sits hunched over the auxiliary cart rack, one earcup of her studio cans clamped tight and the other shoved behind her collar. When the studio door latches behind you, she doesn’t look up right away—just slides a sharp pencil between her fingers.',
      options: [
        {
          id: 'sloane_opt_react_exposed',
          text: '"You’re still speaking to me after I hijacked the open mic at The Static Room?"',
          nextNodeId: 'sloane_react_exposed',
          condition: {
            choiceEquals: { choiceId: 'choice_act2_open_mic', value: 'expose_julian_live' },
          },
        },
        {
          id: 'sloane_opt_react_protected',
          text: '"About The Static Room... I kept Julian’s name off the mic like Cole asked."',
          nextNodeId: 'sloane_react_protected',
          condition: {
            choiceEquals: { choiceId: 'choice_act2_open_mic', value: 'protect_the_club' },
          },
        },
        {
          id: 'sloane_opt_ask_override',
          text: '"I need inside Julian’s steel vault. Give me the keypad override, Sloane."',
          nextNodeId: 'sloane_give_override',
          condition: {
            notFlag: 'flag_act4_vault_open',
            notClue: 'clue_sloane_vault_override',
          },
          effects: {
            addClue: 'clue_sloane_vault_override',
            playSfx: 'ink_click',
          },
        },
        {
          id: 'sloane_opt_after_master',
          text: '"I have Mom and Mara’s master. Are you really ready to throw that bypass switch?"',
          nextNodeId: 'sloane_ready_for_julian',
          condition: {
            flag: 'flag_act4_has_master',
            notFlag: 'flag_act4_ready_for_finale',
          },
        },
        {
          id: 'sloane_opt_after_choice',
          text: '"Sloane—tell me we’re still standing after tonight."',
          nextNodeId: 'sloane_post_choice',
          condition: { flag: 'flag_act4_ready_for_finale' },
        },
        {
          id: 'sloane_opt_leave',
          text: '"Keep your hand near Patch 7B. I’ll handle the darkroom."',
          nextNodeId: null,
        },
      ],
    },

    sloane_react_exposed: {
      id: 'sloane_react_exposed',
      speaker: 'sloane',
      mood: 'warm',
      cameraFocus: 'sloane',
      text: 'She finally glances up, a wry, tired smirk tugging at one corner of her mouth. "Cole nearly had an aneurysm cleaning up the rumor mill, Peyton. And Julian threatened to pull my board hours. Still—watching him sweat under neon for once? Worth the write-up."',
      options: [
        {
          id: 'sloane_exp_high_trust',
          text: '"Good. Because we’re not done making him sweat."',
          nextNodeId: 'sloane_trust_high',
          condition: { minTrust: { character: 'sloane', value: 60 } },
        },
        {
          id: 'sloane_exp_low_trust',
          text: '"I didn’t mean to put your job on the line."',
          nextNodeId: 'sloane_trust_low',
          condition: { maxTrust: { character: 'sloane', value: 59 } },
        },
      ],
    },

    sloane_react_protected: {
      id: 'sloane_react_protected',
      speaker: 'sloane',
      mood: 'guarded',
      cameraFocus: 'sloane',
      text: 'Sloane exhales through her nose and taps a metronome beat against the desk edge. "Cole stayed open another month because you bit your tongue. Doesn’t mean Julian stopped tightening the screws on the rest of us—it just bought him quieter walls."',
      options: [
        {
          id: 'sloane_prot_high_trust',
          text: '"Then let’s stop playing quiet tonight."',
          nextNodeId: 'sloane_trust_high',
          condition: { minTrust: { character: 'sloane', value: 60 } },
        },
        {
          id: 'sloane_prot_low_trust',
          text: '"I thought protecting the club was the only play I had."',
          nextNodeId: 'sloane_trust_low',
          condition: { maxTrust: { character: 'sloane', value: 59 } },
        },
      ],
    },

    sloane_trust_high: {
      id: 'sloane_trust_high',
      speaker: 'sloane',
      mood: 'warm',
      cameraFocus: 'sloane',
      text: '"I’ve got your back, Vance. Patch 7B is already prepped under my elbow. Whatever happens in that red room, nobody in Pinehaven gets to pretend you didn’t show up for Mara."',
      nextNodeId: 'sloane_studio_followup',
    },

    sloane_trust_low: {
      id: 'sloane_trust_low',
      speaker: 'sloane',
      mood: 'guarded',
      cameraFocus: 'sloane',
      text: '"Just don’t burn the whole tower down with me still chained to the desk, okay? Do what you came here to do—get the tape, watch your back with Julian, and don’t ask me to bleed for a ghost."',
      nextNodeId: 'sloane_studio_followup',
    },

    sloane_studio_followup: {
      id: 'sloane_studio_followup',
      speaker: 'peyton',
      mood: 'neutral',
      cameraFocus: 'peyton',
      text: 'Sloane nods toward the darkroom door behind the glass, where a sliver of crimson safelight bleeds across the linoleum.',
      options: [
        {
          id: 'sloane_follow_override',
          text: '"Before I go back there—do you have the override code for the steel vault?"',
          nextNodeId: 'sloane_give_override',
          condition: {
            notFlag: 'flag_act4_vault_open',
            notClue: 'clue_sloane_vault_override',
          },
          effects: {
            addClue: 'clue_sloane_vault_override',
            playSfx: 'ink_click',
          },
        },
        {
          id: 'sloane_follow_done',
          text: '"Stay by the board, Sloane."',
          nextNodeId: null,
        },
      ],
    },

    sloane_give_override: {
      id: 'sloane_give_override',
      speaker: 'sloane',
      mood: 'guarded',
      cameraFocus: 'sloane',
      text: 'She glances once toward the stairwell, tears a sticky note off the talkback monitor, and scribbles six numbers hard enough to dent the pad. "0-4-1-9-8-9, then hold pound. Fire-marshal maintenance override Julian forgot I helped install. Don’t tell him it came from me."',
      nextNodeId: 'sloane_give_override_2',
    },

    sloane_give_override_2: {
      id: 'sloane_give_override_2',
      speaker: 'peyton',
      mood: 'warm',
      cameraFocus: 'peyton',
      text: '1989—the year Mom pressed her first 45. Of course he buried his locks in numbers he thought nobody else cared about anymore. "Thanks, Sloane."',
      nextNodeId: null,
    },

    sloane_ready_for_julian: {
      id: 'sloane_ready_for_julian',
      speaker: 'sloane',
      mood: 'desperate',
      cameraFocus: 'sloane',
      text: '"He’s already in the darkroom pretending to sort negatives, Peyton. If he tries to corner you, remember the talkback mic over the chemical sink isn’t dead—just say the word, and I’ll put every syllable he speaks straight onto 91.7."',
      nextNodeId: null,
    },

    sloane_post_choice: {
      id: 'sloane_post_choice',
      speaker: 'sloane',
      mood: 'vulnerable',
      cameraFocus: 'sloane',
      text: 'Sloane’s hands hover near the master bus, knuckles pale under the console lamps. "The storm’s knocking the tower SWR into the yellow. If you’re going up to the roof, Peyton—don’t look back until your boots hit steel."',
      nextNodeId: null,
    },

    // -------------------------------------------------------------------------
    // 11. act4_julian_confront
    // -------------------------------------------------------------------------
    julian_confront_start: {
      id: 'julian_confront_start',
      speaker: 'julian',
      mood: 'guarded',
      cameraFocus: 'julian',
      text: 'Julian Cross stands beneath the crimson safelight beside the chemical trays, spotless charcoal overcoat draped over his arm like he owns the rain outside. A stainless steel film tong clicks softly between his fingers.',
      options: [
        {
          id: 'julian_opt_no_master',
          text: '"Step away from the vault, Julian. I know about Mom and Mara’s session."',
          nextNodeId: 'julian_taunt_no_master',
          condition: { notFlag: 'flag_act4_has_master' },
        },
        {
          id: 'julian_opt_confront_master',
          text: 'Hold up the quarter-inch master box under the red safelight.',
          nextNodeId: 'julian_standoff_entry',
          condition: {
            flag: 'flag_act4_has_master',
            notFlag: 'flag_act4_ready_for_finale',
          },
          effects: {
            captureRewindCheckpoint: true,
            playSfx: 'rewind_stop',
          },
        },
        {
          id: 'julian_opt_after_broadcast',
          text: 'Look at Julian standing frozen beneath the live ON AIR bleed.',
          nextNodeId: 'julian_aftermath_live',
          condition: { flag: 'flag_act4_on_air_live' },
        },
        {
          id: 'julian_opt_after_bargain',
          text: 'Watch him seal the master reel into his coat.',
          nextNodeId: 'julian_aftermath_bargain',
          condition: { flag: 'flag_act4_devils_bargain' },
        },
      ],
    },

    julian_taunt_no_master: {
      id: 'julian_taunt_no_master',
      speaker: 'julian',
      mood: 'neutral',
      cameraFocus: 'julian',
      text: '"You know a collection of rumors and wet Polaroids, Peyton." Julian doesn’t even turn from the safelight. "Come back when you’re actually holding something worth negotiating over. Until then, you’re just trespassing in a dark room."',
      nextNodeId: null,
    },

    julian_standoff_entry: {
      id: 'julian_standoff_entry',
      speaker: 'julian',
      mood: 'angry',
      cameraFocus: 'julian',
      text: '"Put that back on the shelf, Peyton." His voice drops an octave—no radio polish left in it. From his inside coat pocket he slides a thick folded document and a brass Zippo, snapping the lid open with his thumb. "You recognize this watermark? The Static Room’s overdue lease—plus the signed complaint against Jude for those stolen amps at the pawnshop."',
      nextNodeId: 'julian_standoff_threat',
    },

    julian_standoff_threat: {
      id: 'julian_standoff_threat',
      speaker: 'julian',
      mood: 'guarded',
      cameraFocus: 'julian',
      text: '"Cole’s fifty-four years old with bad knees and a mortgage tied to that bar. And Jude? One phone call from me and he spends his twenties in state custody. Hand me Elena’s master, walk out into the rain, and I burn this paper right here in the sink."',
      options: [
        {
          id: 'standoff_opt_nosebleed',
          text: 'Wipe warm blood from your lip—the Walkman is burning hot against your ribs.',
          nextNodeId: 'julian_nosebleed_reflection',
          condition: { minRewinds: 1 },
          effects: {
            playSfx: 'walkman_click',
          },
        },
        {
          id: 'standoff_opt_expose_mic',
          text: '[REWIND INSIGHT] Signal Sloane’s open booth mic and expose Julian’s stolen masters.',
          isRewindInsight: true,
          nextNodeId: 'julian_expose_open_mic',
          condition: {
            hasClue: 'clue_buyout_blackmail',
            flag: 'flag_act4_has_elena_mara_clue',
          },
          effects: {
            addRewindInsight: 'insight_darkroom_open_mic',
            trustDelta: { sloane: 6, jude: 5, cole: 4, julian: -12 },
            playSfx: 'amp_spark',
            showConsequence:
              "You exposed Julian's master-theft and blackmail directly into Sloane's live booth mic.",
          },
        },
        {
          id: 'standoff_opt_push_back',
          text: '"You think burning Cole’s lease makes you clean? Mara knew what you did."',
          nextNodeId: 'julian_choice_setup',
        },
      ],
    },

    julian_nosebleed_reflection: {
      id: 'julian_nosebleed_reflection',
      speaker: 'peyton',
      mood: 'desperate',
      cameraFocus: 'peyton',
      text: 'A sudden metallic taste floods your mouth. When you swipe the back of your glove across your upper lip, it comes away dark black under the red safelight. Every rewind is tearing a thinner seam through your head—like tape stretched past breaking. You can’t keep rewinding this town forever. Whatever you choose next has to stick.',
      options: [
        {
          id: 'nosebleed_opt_expose',
          text: '[REWIND INSIGHT] Lock eyes with the open booth mic and tear his cover apart on air.',
          isRewindInsight: true,
          nextNodeId: 'julian_expose_open_mic',
          condition: {
            hasClue: 'clue_buyout_blackmail',
            flag: 'flag_act4_has_elena_mara_clue',
          },
          effects: {
            addRewindInsight: 'insight_darkroom_open_mic',
            trustDelta: { sloane: 6, jude: 5, cole: 4, julian: -12 },
            playSfx: 'amp_spark',
            showConsequence:
              "Through a dizzying nosebleed, you forced Julian's confession across Sloane's open booth mic.",
          },
        },
        {
          id: 'nosebleed_opt_face_him',
          text: 'Swallow the blood and face him down.',
          nextNodeId: 'julian_choice_setup',
        },
      ],
    },

    julian_expose_open_mic: {
      id: 'julian_expose_open_mic',
      speaker: 'peyton',
      mood: 'angry',
      cameraFocus: 'peyton',
      text: 'You step right under the talkback grid above the sink—straight into Sloane’s Patch 7B range—and hold your voice steady. "Say that again for 91.7, Julian! Say how you forged buyouts on Harbor & Pine, buried Elena Mercer’s royalties, and locked Mara’s last tape in a vault because she caught you stealing from every kid in Pinehaven!"',
      nextNodeId: 'julian_expose_open_mic_2',
    },

    julian_expose_open_mic_2: {
      id: 'julian_expose_open_mic_2',
      speaker: 'sloane',
      mood: 'warm',
      cameraFocus: 'sloane',
      text: 'The talkback speaker crackles with sudden, razor-sharp feedback as Sloane slams Patch 7B open. "You’re live across the entire coast, Julian. Every fisherman on the jetty and every cruiser on 101 just heard you wave a forged lease and threaten a kid."',
      nextNodeId: 'julian_expose_open_mic_3',
    },

    julian_expose_open_mic_3: {
      id: 'julian_expose_open_mic_3',
      speaker: 'julian',
      mood: 'desperate',
      cameraFocus: 'julian',
      text: 'Julian’s jaw locks hard enough to crack. He lunges toward the darkroom intercom, then freezes—his thumb still hovering over the Zippo wheel. "Turn that off, Sloane! Peyton, listen to me—the tape hasn’t rolled yet! If you walk away right now and hand me that reel, my lawyers bury the mic clip as a hoax and I still shred Cole’s lease and Jude’s file!"',
      nextNodeId: 'julian_major_choice',
    },

    julian_choice_setup: {
      id: 'julian_choice_setup',
      speaker: 'julian',
      mood: 'guarded',
      cameraFocus: 'julian',
      text: '"Mara was reckless, Peyton—just like your mother. She thought one messy B-side would topple a radio network. All it ever buys is ash." Julian flicks the Zippo open, yellow flame trembling against the edge of The Static Room’s lease. "Make your choice. The song, or the people still breathing in this town."',
      nextNodeId: 'julian_major_choice',
    },

    julian_major_choice: {
      id: 'julian_major_choice',
      speaker: 'peyton',
      mood: 'desperate',
      cameraFocus: 'peyton',
      text: 'The red safelight feels like the inside of a heartbeat. On one side: Cole’s life work and Jude’s last chance out of cuffs. On the other: Mom and Mara’s voices, waiting on four inches of oxide to finally break the silence.',
      options: [
        {
          id: 'choice_opt_broadcast_side_b',
          text: 'Broadcast Side B: "Put the needle in the red, Sloane. Everybody in Pinehaven hears Elena and Mara tonight."',
          isMajorChoice: true,
          consequenceHint:
            "Airs Elena & Mara's B-side live across KPINE 91.7 FM, destroying Julian's hold—at a terrible cost to Cole's lease and Jude.",
          nextNodeId: 'julian_branch_broadcast',
          effects: {
            recordMajorChoice: {
              choiceId: 'choice_act4_broadcast_deal',
              optionId: 'broadcast_side_b',
              title: 'Put the Needle in the Red',
              summary:
                "Peyton refused Julian's blackmail and put Elena & Mara's B-side master live across 91.7 FM.",
            },
            setFlag: {
              flag_act4_on_air_live: true,
              flag_act4_ready_for_finale: true,
              flag_act4_reel_cued: true,
            },
            unlockJournal: 'journal_act4_choice_deal',
            trustDelta: {
              sloane: 8,
              mara: 8,
              elena: 6,
              jude: 4,
              cole: -6,
              julian: -15,
            },
            playTrack: 'needle_in_the_red',
            playSfx: 'consequence_chime',
            showConsequence:
              "KPINE 91.7 FM is live with Elena & Mara's B-side—Pinehaven hears the truth, even as Julian vows retaliation.",
            setObjective:
              'Climb the stairwell beside the console to the KPINE transmitter rooftop.',
          },
        },
        {
          id: 'choice_opt_devils_bargain',
          text: 'Take the Devil’s Bargain: "Burn the contract on The Static Room and let Jude walk—and I hand you the master."',
          isMajorChoice: true,
          consequenceHint:
            "Sacrifices Elena & Mara's master reel to Julian so Cole keeps The Static Room and Jude walks free.",
          nextNodeId: 'julian_branch_bargain',
          effects: {
            recordMajorChoice: {
              choiceId: 'choice_act4_broadcast_deal',
              optionId: 'take_devils_bargain',
              title: "Took the Devil's Bargain",
              summary:
                'Peyton surrendered the B-side master to Julian to save Cole’s club and clear Jude from criminal charges.',
            },
            setFlag: {
              flag_act4_on_air_live: false,
              flag_act4_devils_bargain: true,
              flag_act4_ready_for_finale: true,
            },
            clearFlags: ['flag_act4_reel_cued'],
            unlockJournal: 'journal_act4_choice_deal',
            trustDelta: {
              cole: 10,
              jude: 8,
              sloane: -8,
              mara: -6,
              julian: 10,
            },
            playSfx: 'consequence_chime',
            showConsequence:
              'You handed Julian the B-side master to save Cole and Jude—the studio goes cold and silent.',
            setObjective:
              'Climb the stairwell beside the console to the KPINE transmitter rooftop.',
          },
        },
      ],
    },

    julian_branch_broadcast: {
      id: 'julian_branch_broadcast',
      speaker: 'narrator',
      mood: 'angry',
      cameraFocus: 'wide',
      text: 'You shove past Julian’s outstretched arm, yank the darkroom latch, and lunge for the broadcast desk. Sloane already has Patch 7B wide open and the Studer deck spinning; as Channel 4 slides all the way into the red, an acoustic twelve-string blooms out of forty years of static, followed by Mara’s unmistakable laugh right before the first chorus.',
      nextNodeId: 'julian_branch_broadcast_2',
    },

    julian_branch_broadcast_2: {
      id: 'julian_branch_broadcast_2',
      speaker: 'julian',
      mood: 'angry',
      cameraFocus: 'julian',
      text: 'Julian’s Zippo clicks shut. His face goes bone-pale in the crimson glow of the ON AIR sign. "You just burned every bridge left standing in this county, Peyton. By morning, I’ll own the gravel under Cole’s club—and you’ll still be alone on that roof."',
      nextNodeId: 'julian_branch_broadcast_3',
    },

    julian_branch_broadcast_3: {
      id: 'julian_branch_broadcast_3',
      speaker: 'peyton',
      mood: 'desperate',
      cameraFocus: 'peyton',
      text: 'The stairwell door rattles as storm wind tears up from the harbor. Above us, the 91.7 tower beacon bleeds red into the clouds. Whatever is waiting on that rooftop—Mara, the storm, or the end of October—it’s time to go up.',
      nextNodeId: null,
    },

    julian_branch_bargain: {
      id: 'julian_branch_bargain',
      speaker: 'narrator',
      mood: 'vulnerable',
      cameraFocus: 'wide',
      text: 'Your fingers go numb as you hold the cardboard box out across the chemical tray. Julian’s hand closes over Mom’s handwriting and Mara’s blue tape with surgical calm. True to his word, he touches the Zippo flame to the corner of The Static Room’s lease and drops the curling black ash into the steel sink.',
      nextNodeId: 'julian_branch_bargain_2',
    },

    julian_branch_bargain_2: {
      id: 'julian_branch_bargain_2',
      speaker: 'julian',
      mood: 'neutral',
      cameraFocus: 'julian',
      text: '"Wise girl," Julian murmurs, sliding the master reel into his coat and tearing Jude’s pawn complaint clean down the spine. "Cole opens his doors tomorrow. Your drummer sleeps in his own bed. And nobody has to hear ghosts on the radio anymore."',
      nextNodeId: 'julian_branch_bargain_3',
    },

    julian_branch_bargain_3: {
      id: 'julian_branch_bargain_3',
      speaker: 'peyton',
      mood: 'vulnerable',
      cameraFocus: 'peyton',
      text: 'Sloane stares at you through the booth glass like you just cut the strings off her bass mid-song. My hand tightens around the Walkman in my pocket—still holding one last cassette, still warm, still humming. Only place left to go is up into the storm.',
      nextNodeId: null,
    },

    julian_aftermath_live: {
      id: 'julian_aftermath_live',
      speaker: 'julian',
      mood: 'angry',
      cameraFocus: 'julian',
      text: '"Stop staring at me and get out of my station," Julian snaps, his phone already pressed hard to his ear while Elena’s guitar rings through the ceiling speakers. "The tower’s taking lightning up top—go find whatever ghost you think is waiting for you."',
      nextNodeId: null,
    },

    julian_aftermath_bargain: {
      id: 'julian_aftermath_bargain',
      speaker: 'julian',
      mood: 'guarded',
      cameraFocus: 'julian',
      text: 'Julian buttons his overcoat over the hidden master reel. "Our business is finished, Peyton. Take the roof stairs if you want fresh air—just leave my vault alone."',
      nextNodeId: null,
    },

    // -------------------------------------------------------------------------
    // 12. act4_exit_memory
    // -------------------------------------------------------------------------
    exit_memory_start: {
      id: 'exit_memory_start',
      speaker: 'peyton',
      mood: 'desperate',
      cameraFocus: 'hotspot',
      text: 'Cold salt wind howls down the concrete stairwell from the rooftop hatch, smelling of rain, copper, and ozone. Every time you close your eyes, you see the red tower light pulsing like the final second on a cassette counter.',
      options: [
        {
          id: 'exit_opt_climb',
          text: 'Push open the stairwell door and climb to the transmitter rooftop.',
          nextNodeId: null,
          effects: {
            setFlag: { act4_completed: true },
            playSfx: 'footstep',
            advanceToAct: 5,
          },
        },
        {
          id: 'exit_opt_stay',
          text: 'Hold on—take one last look around the studio.',
          nextNodeId: null,
        },
      ],
    },
  },
};

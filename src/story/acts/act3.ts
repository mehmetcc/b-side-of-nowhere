import type { ActScript } from '../../types';

export const act3Script: ActScript = {
  act: 3,
  title: 'The B-Side of Nowhere',
  subtitle: 'Pinehaven Pier & Lighthouse — 11:15 PM',
  epigraph:
    '"People always leave. Sometimes they don’t even pack a bag—they just let the tide erase their tire tracks."',
  initialObjective:
    "Search Mara's faded teal van at the end of the pier and check the 4-track deck on the dash.",
  defaultTrack: 'pier_rain_elegy',

  momentOfCalm: {
    id: 'calm_act3_lighthouse',
    title: 'Lighthouse Rail in Indigo Rain',
    trackId: 'pier_rain_elegy',
    durationSeconds: 28,
    lines: [
      'Rain hammers the galvanized lighthouse rail in steady, metallic sixteenth notes while the black Pacific swallows the end of the pilings.',
      'Every four seconds the lantern room sweeps a pale amber blade through the fog, turning the wet cedar planks into dark glass for half a heartbeat before dropping the coast back into indigo.',
      'Elena used to bring two thermoses of burnt diner coffee out here in November, swearing you could hear the bottom of a chord better when the wind drowned out everything polite.',
      'In my jacket pocket, Mara’s cassette feels heavier than lead—a ribbon of rusted iron oxide carrying whatever she couldn’t survive saying in daylight.',
      'For twenty-eight seconds, nobody is asking me to forgive Jude, outrun Julian Cross, or pretend Pinehaven was ever gentle.',
      'Just the salt spray on my knuckles, a heartbeat syncing with 74 BPM, and the quiet certainty that I am not leaving this pier without the truth.',
    ],
  },

  hotspots: {
    act3_mara_van_door: {
      id: 'act3_mara_van_door',
      label: "Mara's Faded Teal Van",
      action: 'USE',
      dialogueStartNodeId: 'act3_van_start',
    },
    act3_four_track: {
      id: 'act3_four_track',
      label: '4-Track Cassette Deck',
      action: 'USE',
      dialogueStartNodeId: 'act3_four_track_start',
    },
    act3_payphone: {
      id: 'act3_payphone',
      label: 'Flickering Glass Payphone',
      action: 'USE',
      dialogueStartNodeId: 'act3_payphone_start',
    },
    act3_boathouse_lock: {
      id: 'act3_boathouse_lock',
      label: 'Rusted Boathouse Padlock',
      action: 'LOOK',
      dialogueStartNodeId: 'act3_boathouse_start',
    },
    act3_pier_flowers: {
      id: 'act3_pier_flowers',
      label: 'Lilies & Picks on Pier 4',
      action: 'LOOK',
      dialogueStartNodeId: 'act3_flowers_start',
    },
    act3_lighthouse_door: {
      id: 'act3_lighthouse_door',
      label: 'Locked Lighthouse Door (M + P + E)',
      action: 'USE',
      dialogueStartNodeId: 'act3_lighthouse_door_start',
    },
    act3_lantern_crate: {
      id: 'act3_lantern_crate',
      label: 'Harbor Tackle Box',
      action: 'USE',
      dialogueStartNodeId: 'act3_crate_start',
    },
    act3_lighthouse_calm: {
      id: 'act3_lighthouse_calm',
      label: 'Sit by the Lighthouse Rail',
      action: 'SIT',
      dialogueStartNodeId: 'act3_lighthouse_calm_sit',
      isMomentOfCalm: true,
      momentOfCalmId: 'calm_act3_lighthouse',
    },
    act3_pier_edge: {
      id: 'act3_pier_edge',
      label: 'Slick Pier Railing',
      action: 'LOOK',
      dialogueStartNodeId: 'act3_pier_edge_start',
    },
    act3_jude_rain: {
      id: 'act3_jude_rain',
      label: 'Jude (Standing in the Rain)',
      action: 'TALK',
      dialogueStartNodeId: 'act3_jude_start',
    },
    act3_exit_kpine: {
      id: 'act3_exit_kpine',
      label: 'Coast Road Gate to KPINE 91.7 FM',
      action: 'USE',
      dialogueStartNodeId: 'act3_exit_start',
      isExitToNextAct: true,
      condition: {
        flag: 'flag_act3_ready_for_kpine',
      },
    },
  },

  dialogues: {
    // -----------------------------------------------------------------------
    // 1. Mara's Teal Van Door & Glovebox
    // -----------------------------------------------------------------------
    act3_van_start: {
      id: 'act3_van_start',
      speaker: 'peyton',
      mood: 'guarded',
      cameraFocus: 'hotspot',
      text: "Mara's '88 teal Dodge van sits crooked against the wheel stop, hazard switch clicking dead against a drained battery. Her bumper sticker—'TRUST ANALOG, NOT LANDLORDS'—is peeling off in the rain.",
      autoEffects: {
        playSfx: 'footstep',
      },
      options: [
        {
          id: 'van_open_glovebox',
          text: 'Pull open the swollen passenger door and search the glovebox',
          condition: {
            notFlag: 'flag_act3_van_searched',
          },
          nextNodeId: 'act3_van_glovebox_1',
        },
        {
          id: 'van_recheck',
          text: 'Look over the Polaroid and chord chart again',
          condition: {
            flag: 'flag_act3_van_searched',
          },
          nextNodeId: 'act3_van_recheck',
        },
        {
          id: 'van_leave',
          text: 'Step back out into the rain',
          nextNodeId: null,
        },
      ],
    },

    act3_van_glovebox_1: {
      id: 'act3_van_glovebox_1',
      speaker: 'narrator',
      cameraFocus: 'hotspot',
      text: 'The door groans like an ungreased amp hinge. Inside, the cab smells of wet pine needles, cold clove smoke, and old upholstery foam. You pop the glovebox latch; a rusted spring flings the door open onto your knees.',
      autoEffects: {
        playSfx: 'page_turn',
      },
      nextNodeId: 'act3_van_glovebox_2',
    },

    act3_van_glovebox_2: {
      id: 'act3_van_glovebox_2',
      speaker: 'peyton',
      mood: 'vulnerable',
      cameraFocus: 'peyton',
      text: "Under two dead lighters and a stack of parking tickets sits a salt-spotted Polaroid—Mom on the lighthouse steps with her arm around me and Mara, all three of us grinning like nobody in this town could ever touch us.",
      nextNodeId: 'act3_van_glovebox_3',
    },

    act3_van_glovebox_3: {
      id: 'act3_van_glovebox_3',
      speaker: 'peyton',
      mood: 'guarded',
      cameraFocus: 'hotspot',
      text: "Folded around the photo is a stained spiral page of guitar tabs in Mara's sharp, cramped handwriting: 'B-SIDE SPLICE @ 04:19 — IF SOMETHING HAPPENS TO ME, CHECK THE 4-TRACK UNDER THE DASH. VAULT TELLS ALL.'",
      autoEffects: {
        setFlag: { flag_act3_van_searched: true },
        addClue: 'clue_van_chord_chart',
        addItem: {
          id: 'item_van_polaroid',
          label: 'Salt-Stained Lighthouse Polaroid',
          persistsAcrossRewind: true,
        },
        unlockSketch: 'sketch_maras_van',
        unlockJournal: 'journal_act3_pier_rain',
        playSfx: 'ink_click',
        showConsequence:
          'Found Mara’s chord chart & Polaroid. Check the 4-track deck on the dash.',
        setObjective:
          "Inspect the 4-track cassette deck mounted beneath Mara's dashboard.",
      },
      nextNodeId: null,
    },

    act3_van_recheck: {
      id: 'act3_van_recheck',
      speaker: 'peyton',
      mood: 'vulnerable',
      cameraFocus: 'peyton',
      text: "The Polaroid edges are soft from damp air, and Mara's chord chart still points straight at the Tascam bolted under the steering column. 'B-Side Splice @ 04:19.' She knew someone was coming for her.",
      nextNodeId: null,
    },

    // -----------------------------------------------------------------------
    // 2. 4-Track Cassette Deck (Minigame / Rewind Puzzle A)
    // -----------------------------------------------------------------------
    act3_four_track_start: {
      id: 'act3_four_track_start',
      speaker: 'peyton',
      mood: 'guarded',
      cameraFocus: 'hotspot',
      text: 'Bolted beneath the dash with plumbing straps sits a bruised Tascam 4-track deck wired straight to the van battery. Two VU needles glow faint amber in the dark.',
      autoEffects: {
        playSfx: 'walkman_click',
      },
      options: [
        {
          id: 'four_track_play_decoded',
          text: "Press PLAY on Mara's decoded B-side master",
          condition: {
            anyOf: [{ flag: 'flag_act3_tape_decoded' }, { flag: 'tape_spliced' }],
          },
          nextNodeId: 'act3_four_track_decoded_1',
        },
        {
          id: 'four_track_launch_splice',
          text: 'Pull out the chewed cassette and splice the severed B-side ribbon',
          condition: {
            notFlag: 'flag_act3_tape_decoded',
          },
          effects: {
            triggerMinigame: 'tape_splice',
            playSfx: 'tape_splice',
          },
          nextNodeId: 'act3_four_track_splicing',
        },
        {
          id: 'four_track_leave',
          text: 'Leave the dashboard deck alone for now',
          nextNodeId: null,
        },
      ],
    },

    act3_four_track_splicing: {
      id: 'act3_four_track_splicing',
      speaker: 'narrator',
      cameraFocus: 'hotspot',
      text: 'You lay the slack brown ribbon across your knee with a razor and splicing block—one clean diagonal cut will line up the hidden B-side track beneath the hiss.',
      options: [
        {
          id: 'four_track_after_splice_play',
          text: 'Snap the spliced cassette back into the 4-track and hit PLAY',
          condition: {
            anyOf: [{ flag: 'flag_act3_tape_decoded' }, { flag: 'tape_spliced' }],
          },
          nextNodeId: 'act3_four_track_decoded_1',
        },
        {
          id: 'four_track_after_splice_close',
          text: 'Step back once the splice block clears',
          nextNodeId: null,
        },
      ],
    },

    act3_four_track_decoded_1: {
      id: 'act3_four_track_decoded_1',
      speaker: 'mara',
      speakerLabel: 'Mara (4-Track B-Side)',
      mood: 'ghostly',
      cameraFocus: 'hotspot',
      text: "Static clears into the unmistakable rattle of Mara's breath against a cheap dynamic mic. Rain drums on a tin roof behind her. 'Peyton—if you’re hearing Track 4, don’t let Julian near the broadcast console.'",
      autoEffects: {
        playTrack: 'ghost_on_91_7',
        playSfx: 'rewind_stop',
      },
      nextNodeId: 'act3_four_track_decoded_2',
    },

    act3_four_track_decoded_2: {
      id: 'act3_four_track_decoded_2',
      speaker: 'mara',
      speakerLabel: 'Mara (4-Track B-Side)',
      mood: 'desperate',
      cameraFocus: 'hotspot',
      text: "'I found Elena’s unedited 1989 master in the KPINE vault—he didn’t just shelve her record, Pey, he stripped her publishing and buried the tape so nobody would know who actually wrote the Pinehaven sessions. Vault code is 09-17-89. Her pressing date.'",
      nextNodeId: 'act3_four_track_decoded_3',
    },

    act3_four_track_decoded_3: {
      id: 'act3_four_track_decoded_3',
      speaker: 'mara',
      speakerLabel: 'Mara (4-Track B-Side)',
      mood: 'vulnerable',
      cameraFocus: 'hotspot',
      text: "'Jude tried to stop me from bringing the reel down here tonight. We yelled. He doesn't know I hid the key copy in the station air duct. If headlights find me before you do—play the B-side on 91.7 and burn his whole myth down.'",
      nextNodeId: 'act3_four_track_decoded_4',
    },

    act3_four_track_decoded_4: {
      id: 'act3_four_track_decoded_4',
      speaker: 'peyton',
      mood: 'angry',
      cameraFocus: 'peyton',
      text: 'The capstan clicks off, leaving only rain beating against the windshield. My knuckles are white around the dash bezel. Jude was down here with her that night—and he never told me.',
      autoEffects: {
        setFlag: { flag_act3_tape_decoded: true },
        addClue: 'clue_vault_code',
        unlockJournal: 'journal_act3_maras_voice',
        unlockVinyl: 'ghost_on_91_7',
        playSfx: 'consequence_chime',
        showConsequence:
          'Decoded Mara’s B-side tape: KPINE vault code 09-17-89. Confront Jude on the pier.',
        setObjective:
          'Confront Jude out on the slick pier railing about the night Mara vanished.',
      },
      nextNodeId: null,
    },

    // -----------------------------------------------------------------------
    // 3. Flickering Glass Payphone
    // -----------------------------------------------------------------------
    act3_payphone_start: {
      id: 'act3_payphone_start',
      speaker: 'peyton',
      mood: 'guarded',
      cameraFocus: 'hotspot',
      text: 'A salt-frosted glass phone booth flickers sickly mint against the storm. Someone scratched "NO ONE ANSWERS IN PINEHAVEN" into the aluminum coin return.',
      options: [
        {
          id: 'payphone_redial',
          text: 'Lift the heavy receiver and press REDIAL',
          nextNodeId: 'act3_payphone_voicemail_1',
        },
        {
          id: 'payphone_leave',
          text: 'Let the booth buzz in the rain',
          nextNodeId: null,
        },
      ],
    },

    act3_payphone_voicemail_1: {
      id: 'act3_payphone_voicemail_1',
      speaker: 'narrator',
      cameraFocus: 'hotspot',
      text: 'Two mechanical clicks, a burst of wet coastal static, and the ghost of an automated carrier loop. Then Mara’s voice cuts through—recorded from this very booth, October 14, 3:14 AM.',
      autoEffects: {
        playSfx: 'walkman_click',
      },
      nextNodeId: 'act3_payphone_voicemail_2',
    },

    act3_payphone_voicemail_2: {
      id: 'act3_payphone_voicemail_2',
      speaker: 'mara',
      speakerLabel: 'Mara (3:14 AM Voicemail)',
      mood: 'desperate',
      cameraFocus: 'hotspot',
      text: "'Peyton, pick up, pick up—look, Jude walked back up the road ten minutes ago and now there’s a black sedan idling by the boathouse with its brights off. Tell Sloane not to—'",
      nextNodeId: 'act3_payphone_voicemail_3',
    },

    act3_payphone_voicemail_3: {
      id: 'act3_payphone_voicemail_3',
      speaker: 'peyton',
      mood: 'vulnerable',
      cameraFocus: 'peyton',
      text: "A heavy car door thuds through the earpiece, followed by a sharp dial tone. That message never hit my phone—which means either the tower dropped it, or someone scrubbed my carrier log before sunrise.",
      autoEffects: {
        addClue: 'clue_3am_voicemail',
        playSfx: 'ink_click',
      },
      nextNodeId: null,
    },

    // -----------------------------------------------------------------------
    // 4. Rusted Boathouse Padlock
    // -----------------------------------------------------------------------
    act3_boathouse_start: {
      id: 'act3_boathouse_start',
      speaker: 'peyton',
      mood: 'guarded',
      cameraFocus: 'hotspot',
      text: 'A thick galvanized chain snakes through the cedar boathouse handles, clenched shut by a heavy brass padlock stamped "KPN-HOLDINGS // J. CROSS."',
      nextNodeId: 'act3_boathouse_2',
    },

    act3_boathouse_2: {
      id: 'act3_boathouse_2',
      speaker: 'peyton',
      mood: 'angry',
      cameraFocus: 'peyton',
      text: 'I test the shackle. The outer brass is green with salt spray, sure—but inside the keyway, the pins gleam fresh and oily. Julian isn’t letting this pier rot out of nostalgia; he’s keeping something dry behind these doors.',
      autoEffects: {
        addClue: 'clue_boathouse_seal',
        playSfx: 'ink_click',
      },
      nextNodeId: null,
    },

    // -----------------------------------------------------------------------
    // 5. Rain-Soaked Lilies & Guitar Picks on Pier 4
    // -----------------------------------------------------------------------
    act3_flowers_start: {
      id: 'act3_flowers_start',
      speaker: 'peyton',
      mood: 'vulnerable',
      cameraFocus: 'hotspot',
      text: 'Half a dozen white lilies, bruised translucent by salt spray, hang lashed to Pier 4’s black piling with electrical tape. Wedged into the wet ribbon are three guitar picks—two tortoise-shell mediums with Mara’s scratched initials, and one pearloid pick that used to sit on Mom’s amp.',
      nextNodeId: 'act3_flowers_2',
    },

    act3_flowers_2: {
      id: 'act3_flowers_2',
      speaker: 'peyton',
      mood: 'guarded',
      cameraFocus: 'peyton',
      text: 'This town loves a tragic bouquet. They’ll tape flowers to wood and call it closure before they ever ask why a nineteen-year-old girl vanished with a reel of studio tape. Not this time. I sketch the piling fast before the ink blurs.',
      autoEffects: {
        unlockSketch: 'sketch_pier_rain',
        playSfx: 'page_turn',
      },
      nextNodeId: null,
    },

    // -----------------------------------------------------------------------
    // 6. Locked Lighthouse Door (Carved M + P + E)
    // -----------------------------------------------------------------------
    act3_lighthouse_door_start: {
      id: 'act3_lighthouse_door_start',
      speaker: 'peyton',
      mood: 'vulnerable',
      cameraFocus: 'hotspot',
      text: 'Salt-bleached oak swells tight inside the lighthouse doorframe. Just below the latch, someone dug three crooked initials into the grain with a house key years ago: M + P + E.',
      options: [
        {
          id: 'lighthouse_use_key',
          text: 'Unlock the swollen oak door with the spare brass harbor key',
          condition: {
            hasItem: 'item_lighthouse_key',
          },
          nextNodeId: 'act3_lighthouse_inside_1',
        },
        {
          id: 'lighthouse_rattle',
          text: 'Try the rusted handle',
          condition: {
            notFlag: 'flag_act3_lighthouse_opened',
          },
          nextNodeId: 'act3_lighthouse_locked',
        },
        {
          id: 'lighthouse_leave',
          text: 'Step back from the threshold',
          nextNodeId: null,
        },
      ],
    },

    act3_lighthouse_locked: {
      id: 'act3_lighthouse_locked',
      speaker: 'peyton',
      mood: 'guarded',
      cameraFocus: 'peyton',
      text: 'Deadbolted tight. Mom used to joke the harbor watch kept their spare brass key tucked down in the orange tackle box near the breakwater whenever the storm shutter jammed.',
      nextNodeId: null,
    },

    act3_lighthouse_inside_1: {
      id: 'act3_lighthouse_inside_1',
      speaker: 'narrator',
      cameraFocus: 'hotspot',
      text: 'The brass teeth catch with a gritty turn. Inside the circular brick stairwell, the rain drops to a muffled roar. On the third riser sits a dry wool blanket and a scrawl of white chalk across the brick: "91.7 IS THE ONLY SIGNAL THAT REACHES THE COAST."',
      autoEffects: {
        setFlag: { flag_act3_lighthouse_opened: true },
        playSfx: 'walkman_click',
      },
      nextNodeId: 'act3_lighthouse_inside_2',
    },

    act3_lighthouse_inside_2: {
      id: 'act3_lighthouse_inside_2',
      speaker: 'peyton',
      mood: 'vulnerable',
      cameraFocus: 'peyton',
      text: 'Mara’s handwriting. She hid up here waiting for the fog to clear—or waiting for someone she thought was on her side. I pull the door shut behind me so the rain doesn’t wash the chalk away.',
      nextNodeId: null,
    },

    // -----------------------------------------------------------------------
    // 7. Harbor Tackle Box
    // -----------------------------------------------------------------------
    act3_crate_start: {
      id: 'act3_crate_start',
      speaker: 'peyton',
      mood: 'neutral',
      cameraFocus: 'hotspot',
      text: 'A salt-pitted metal harbor tackle box sits chained beneath the breakwater bench, lid half-unlatched.',
      options: [
        {
          id: 'crate_rummage',
          text: 'Lift the tray and check under the tangled lures',
          condition: {
            notFlag: 'flag_act3_crate_looted',
          },
          nextNodeId: 'act3_crate_loot',
        },
        {
          id: 'crate_already_looted',
          text: 'Check the empty compartment',
          condition: {
            flag: 'flag_act3_crate_looted',
          },
          nextNodeId: 'act3_crate_empty',
        },
        {
          id: 'crate_leave',
          text: 'Leave the tackle box shut',
          nextNodeId: null,
        },
      ],
    },

    act3_crate_loot: {
      id: 'act3_crate_loot',
      speaker: 'peyton',
      mood: 'warm',
      cameraFocus: 'hotspot',
      text: "Under a coil of dry monofilament lies a heavy brass key tagged 'OVERLOOK'—and wedged beside it, Mara's favorite brass guitar capo, taped in neon green gaffer so she wouldn’t lose it on dark stages.",
      autoEffects: {
        setFlag: { flag_act3_crate_looted: true },
        addItem: {
          id: 'item_lighthouse_key',
          label: 'Spare Brass Lighthouse Key',
          persistsAcrossRewind: false,
        },
        playSfx: 'ink_click',
      },
      nextNodeId: 'act3_crate_loot_capo',
    },

    act3_crate_loot_capo: {
      id: 'act3_crate_loot_capo',
      speaker: 'peyton',
      mood: 'vulnerable',
      cameraFocus: 'peyton',
      text: 'I slip the capo onto my jacket pocket clip. Feels weird—like holding someone’s place in a song they walked away from mid-verse.',
      autoEffects: {
        addItem: {
          id: 'item_maras_capo',
          label: "Mara's Neon-Taped Guitar Capo",
          persistsAcrossRewind: true,
        },
      },
      nextNodeId: null,
    },

    act3_crate_empty: {
      id: 'act3_crate_empty',
      speaker: 'peyton',
      mood: 'neutral',
      cameraFocus: 'peyton',
      text: 'Only wet lead sinkers and dead flare caps left inside. Already grabbed the overlook key and Mara’s capo.',
      nextNodeId: null,
    },

    // -----------------------------------------------------------------------
    // 8. Moment of Calm — Lighthouse Rail
    // -----------------------------------------------------------------------
    act3_lighthouse_calm_sit: {
      id: 'act3_lighthouse_calm_sit',
      speaker: 'peyton',
      mood: 'vulnerable',
      cameraFocus: 'wide',
      text: 'I hook my boots onto the bottom rail of the lighthouse overlook and let the indigo rain blur the coastline into charcoal and salt.',
      autoEffects: {
        unlockSketch: 'sketch_lighthouse_beam',
        unlockVinyl: 'pier_rain_elegy',
        playTrack: 'pier_rain_elegy',
      },
      nextNodeId: null,
    },

    // -----------------------------------------------------------------------
    // 9. Slick Wooden Pier Railing (Foreshadowing)
    // -----------------------------------------------------------------------
    act3_pier_edge_start: {
      id: 'act3_pier_edge_start',
      speaker: 'peyton',
      mood: 'guarded',
      cameraFocus: 'hotspot',
      text: 'Twelve feet down, black swells slam the pilings hard enough to make the whole deck shudder. Right here at the corner post, the cedar rail has sheared off its rusted carriage bolt—one wrong lean and the whole board goes straight into the surf.',
      nextNodeId: null,
    },

    // -----------------------------------------------------------------------
    // 10. Jude in the Rain — Rewind Puzzle B + Major Choice #3
    // -----------------------------------------------------------------------
    act3_jude_start: {
      id: 'act3_jude_start',
      speaker: 'jude',
      mood: 'guarded',
      cameraFocus: 'jude',
      text: 'Jude stands coatless near the seaward pilings, rain plastering dark curls to his forehead, hands buried deep in his denim jacket.',
      options: [
        {
          id: 'jude_before_tape',
          text: 'Ask Jude what really happened down here the night Mara disappeared',
          condition: {
            notFlag: 'flag_act3_tape_decoded',
          },
          nextNodeId: 'act3_jude_not_ready',
        },
        {
          id: 'jude_after_tape',
          text: "Confront Jude with Mara's decoded B-side tape",
          condition: {
            flag: 'flag_act3_tape_decoded',
            notFlag: 'flag_act3_ready_for_kpine',
          },
          nextNodeId: 'act3_jude_rain_hub',
        },
        {
          id: 'jude_aftermath_talk',
          text: 'Check in with Jude before heading up to KPINE 91.7 FM',
          condition: {
            flag: 'flag_act3_ready_for_kpine',
          },
          nextNodeId: 'act3_jude_aftermath',
        },
        {
          id: 'jude_step_back',
          text: 'Keep your distance for a second',
          nextNodeId: null,
        },
      ],
    },

    act3_jude_not_ready: {
      id: 'act3_jude_not_ready',
      speaker: 'jude',
      mood: 'vulnerable',
      cameraFocus: 'jude',
      text: "'Pey, wait—please. Don’t make me say half of this while you’re guessing in the dark. Her teal van is right behind us. Check the glovebox, fix whatever's jammed in that 4-track on the dash, and hear Mara’s voice first. Then come back and hit me with whatever you’ve got.'",
      nextNodeId: null,
    },

    act3_jude_rain_hub: {
      id: 'act3_jude_rain_hub',
      speaker: 'peyton',
      mood: 'angry',
      cameraFocus: 'peyton',
      text: 'The rain runs straight down my collar as I close the distance between us. Behind him, the sheared corner railing trembles every time a wave breaks.',
      options: [
        {
          id: 'jude_rewind_sleeve_catch',
          text: 'Grab Jude by the denim sleeve before he backs onto the rotted rail',
          isRewindInsight: true,
          consequenceHint: 'Rewind Insight: Stop Jude before the pier board snaps.',
          condition: {
            notFlag: 'flag_act3_jude_slipped',
            hasClue: 'clue_jude_guilt',
          },
          effects: {
            playSfx: 'rewind_stop',
          },
          nextNodeId: 'act3_jude_rewind_save_1',
        },
        {
          id: 'jude_confront_first_time',
          text: "'She left your name on the B-side, Jude. Tell me what you did out here.'",
          condition: {
            notClue: 'clue_jude_guilt',
          },
          nextNodeId: 'act3_jude_confront_1',
        },
        {
          id: 'jude_confront_hesitate_after_rewind',
          text: 'Let Jude speak first, keeping one eye on the cracked cedar rail',
          condition: {
            notFlag: 'flag_act3_jude_slipped',
            hasClue: 'clue_jude_guilt',
          },
          nextNodeId: 'act3_jude_slip',
        },
        {
          id: 'jude_lunge_recover_if_slipped',
          text: 'Lunge across the slick planks and haul Jude back from the drop',
          condition: {
            flag: 'flag_act3_jude_slipped',
            hasClue: 'clue_jude_guilt',
          },
          nextNodeId: 'act3_jude_lunge_save',
        },
      ],
    },

    act3_jude_confront_1: {
      id: 'act3_jude_confront_1',
      speaker: 'peyton',
      mood: 'angry',
      cameraFocus: 'peyton',
      text: "'You told me by the Comet you hadn’t seen Mara since Tuesday! I just listened to her 4-track, Jude. You drove her down here at two in the morning!'",
      nextNodeId: 'act3_jude_confront_2',
    },

    act3_jude_confront_2: {
      id: 'act3_jude_confront_2',
      speaker: 'jude',
      mood: 'desperate',
      cameraFocus: 'jude',
      text: "'Because I was terrified, okay?! She called me shaking after she broke into Julian’s archive. She had Elena’s master reel zipped inside her coat and she wanted me to drive her to the ferry dock with no headlights!'",
      nextNodeId: 'act3_jude_confession',
    },

    act3_jude_confession: {
      id: 'act3_jude_confession',
      speaker: 'jude',
      mood: 'vulnerable',
      cameraFocus: 'jude',
      text: "'I begged her to give the reel back before Julian ruined my family’s shop too. We screamed right by that van until my throat bled. I slammed the door, walked halfway up the gravel bend... and when I looked back, taillights were already pulling away toward KPINE. I left her alone in the dark, Pey.'",
      autoEffects: {
        captureRewindCheckpoint: true,
        addClue: 'clue_jude_guilt',
        playSfx: 'lightning_crack',
      },
      nextNodeId: 'act3_jude_slip',
    },

    act3_jude_slip: {
      id: 'act3_jude_slip',
      speaker: 'narrator',
      cameraFocus: 'wide',
      text: "Thunder cracks dead overhead. Jude steps backward, flinching from your glare—straight onto the moss-slick corner planks. The sheared cedar rail snaps with a gunshot crack, his boots shoot out from under him, and for one sickening second he's sliding over twelve feet of black surf.",
      autoEffects: {
        setFlag: { flag_act3_jude_slipped: true },
        playSfx: 'footstep',
        showConsequence:
          'Jude slipped through the rotted rail! Press [R] to Rewind before the board snaps—or lunge to save him now.',
      },
      options: [
        {
          id: 'jude_lunge_now',
          text: 'Lunge onto the slick planks and catch his wrist before he drops',
          nextNodeId: 'act3_jude_lunge_save',
        },
      ],
    },

    act3_jude_lunge_save: {
      id: 'act3_jude_lunge_save',
      speaker: 'peyton',
      mood: 'desperate',
      cameraFocus: 'jude',
      text: "I throw myself flat across the wet cedar, skinning both palms raw as my fingers lock around Jude's wrist. Dead weight jerks my shoulder nearly out of its socket before I drag him—coughing, soaked, ribs bruised—back onto solid timber.",
      autoEffects: {
        trustDelta: { jude: 5 },
        unlockJournal: 'journal_act3_jude_edge',
        playSfx: 'consequence_chime',
        showConsequence: 'Pulled Jude back from the rotted pier rail in the storm.',
      },
      nextNodeId: 'act3_jude_major_choice',
    },

    act3_jude_rewind_save_1: {
      id: 'act3_jude_rewind_save_1',
      speaker: 'peyton',
      mood: 'desperate',
      cameraFocus: 'jude',
      text: "Time snaps backward with a cold static taste behind my teeth. Before Jude can take that blind half-step toward the broken carriage bolt, I lunge forward, grab both fists full of his soaked denim collar, and yank him straight against my chest.",
      autoEffects: {
        trustDelta: { jude: 20 },
        addRewindInsight: 'insight_pier_confession',
        unlockJournal: 'journal_act3_jude_edge',
        playSfx: 'consequence_chime',
        showConsequence:
          'Rewind Insight: Caught Jude before the rotted board gave way (+20 Jude Trust).',
      },
      nextNodeId: 'act3_jude_rewind_save_2',
    },

    act3_jude_rewind_save_2: {
      id: 'act3_jude_rewind_save_2',
      speaker: 'jude',
      mood: 'vulnerable',
      cameraFocus: 'jude',
      text: "Behind his heel, a single splinter breaks off the rotted rail and vanishes into the foam twelve feet down. Jude stares at the empty drop, then buries his shaking forehead against my wet shoulder. 'How did you—Pey, how did you know that board was gone?'",
      nextNodeId: 'act3_jude_major_choice',
    },

    act3_jude_major_choice: {
      id: 'act3_jude_major_choice',
      speaker: 'jude',
      mood: 'vulnerable',
      cameraFocus: 'jude',
      text: "Water pours off both of us while the lighthouse beam swings past. Jude wipes rain from his eyes, voice ragged and small. 'Look at me, Peyton. Julian has security on the bluff road and half the town council in his pocket. If we walk up to KPINE tonight, there's no coming back to quiet lives. Tell me what we're doing.'",
      options: [
        {
          id: 'run_away_together',
          text: '"Screw Pinehaven. Screw Julian. After tonight, we take the Comet south and never look back."',
          isMajorChoice: true,
          consequenceHint: 'Major Choice: Promise Jude you will run away together after tonight.',
          effects: {
            trustDelta: { jude: 15 },
            setFlag: {
              flag_act3_ready_for_kpine: true,
              flag_burn_highway_eligible: true,
            },
            recordMajorChoice: {
              choiceId: 'choice_act3_jude_promise',
              optionId: 'run_away_together',
              title: 'Run Away South Together',
              summary:
                'Peyton swore to Jude that once they expose Julian at KPINE, they would take the Comet south and burn every bridge to Pinehaven.',
            },
            playSfx: 'consequence_chime',
            showConsequence:
              'Major Choice: You promised Jude a way out—together (+15 Jude Trust).',
            setObjective:
              'Take the coast road gate up to KPINE 91.7 FM before midnight.',
          },
          nextNodeId: 'act3_jude_choice_run_away',
        },
        {
          id: 'finish_this_alone',
          text: '"I can\'t put your life on the line too, Jude. Stay back—this tape is between me and Julian."',
          isMajorChoice: true,
          consequenceHint: 'Major Choice: Push Jude back to face Julian alone.',
          effects: {
            trustDelta: { jude: -5 },
            setFlag: {
              flag_act3_ready_for_kpine: true,
            },
            recordMajorChoice: {
              choiceId: 'choice_act3_jude_promise',
              optionId: 'finish_this_alone',
              title: 'Finish This Alone',
              summary:
                'Peyton refused to let Jude risk everything for her mother’s ghost, swearing to confront Julian at KPINE alone.',
            },
            playSfx: 'consequence_chime',
            showConsequence:
              'Major Choice: You told Jude to stay behind while you face Julian alone (-5 Jude Trust).',
            setObjective:
              'Take the coast road gate up to KPINE 91.7 FM before midnight.',
          },
          nextNodeId: 'act3_jude_choice_alone',
        },
      ],
    },

    act3_jude_choice_run_away: {
      id: 'act3_jude_choice_run_away',
      speaker: 'jude',
      mood: 'warm',
      cameraFocus: 'jude',
      text: "Something breaks loose behind his ribs—not relief exactly, more like a chord finally resolving after four bars of feedback. 'Full tank in the Comet, Pey. Just tell me when to turn the key. I’m walking up that hill with you.'",
      nextNodeId: null,
    },

    act3_jude_choice_alone: {
      id: 'act3_jude_choice_alone',
      speaker: 'jude',
      mood: 'guarded',
      cameraFocus: 'jude',
      text: "Jude goes rigid, jaw clenching against the wind. 'Don't give me that noble martyr routine, Peyton—you look just like Elena when you lock everyone out. Fine. Watch the stairs inside the lobby. If you don't come out by twelve-thirty, I'm kicking the door in anyway.'",
      nextNodeId: null,
    },

    act3_jude_aftermath: {
      id: 'act3_jude_aftermath',
      speaker: 'jude',
      mood: 'guarded',
      cameraFocus: 'jude',
      text: 'Jude nods toward the coast road gate glowing beneath the sodium floodlight.',
      options: [
        {
          id: 'jude_aftermath_run',
          text: '"Keys are in my pocket. Ready for the bluff?"',
          condition: {
            choiceEquals: {
              choiceId: 'choice_act3_jude_promise',
              value: 'run_away_together',
            },
          },
          nextNodeId: 'act3_jude_aftermath_run_reply',
        },
        {
          id: 'jude_aftermath_alone',
          text: '"Stay by the van until the transmitter cuts over."',
          condition: {
            choiceEquals: {
              choiceId: 'choice_act3_jude_promise',
              value: 'finish_this_alone',
            },
          },
          nextNodeId: 'act3_jude_aftermath_alone_reply',
        },
      ],
    },

    act3_jude_aftermath_run_reply: {
      id: 'act3_jude_aftermath_run_reply',
      speaker: 'jude',
      mood: 'warm',
      cameraFocus: 'jude',
      text: "'Right behind you, Vance. Let's go haunt 91.7.'",
      nextNodeId: null,
    },

    act3_jude_aftermath_alone_reply: {
      id: 'act3_jude_aftermath_alone_reply',
      speaker: 'jude',
      mood: 'vulnerable',
      cameraFocus: 'jude',
      text: "'Just... keep the Walkman rolling so I know you’re breathing, okay? Go.'",
      nextNodeId: null,
    },

    // -----------------------------------------------------------------------
    // 11. Exit to Act 4 (KPINE 91.7 FM)
    // -----------------------------------------------------------------------
    act3_exit_start: {
      id: 'act3_exit_start',
      speaker: 'peyton',
      mood: 'guarded',
      cameraFocus: 'wide',
      text: 'Up on Pinehaven Bluff, the red aircraft warning strobe on KPINE 91.7 FM pulses through the storm like an exposed nerve. Mara’s vault code burns in my pocket.',
      options: [
        {
          id: 'exit_to_kpine_confirm',
          text: 'Push through the pier gate and head up to KPINE 91.7 FM',
          effects: {
            setFlag: { act3_completed: true },
            playSfx: 'walkman_click',
            advanceToAct: 4,
          },
          nextNodeId: null,
        },
        {
          id: 'exit_to_kpine_stay',
          text: 'Stay on the pier a little longer',
          nextNodeId: null,
        },
      ],
    },
  },
};

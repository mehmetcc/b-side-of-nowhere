// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createChapterStartState, createInitialStoryState } from '../src/story/initialState';
import type { DialogueNode, DialogueOption, EndingId, ProjectedHotspot } from '../src/types';
import { DialogueOverlay } from '../src/ui/DialogueOverlay';
import { DiegeticPrompts } from '../src/ui/DiegeticPrompts';
import { EndingSummary } from '../src/ui/EndingSummary';
import { GameHUD } from '../src/ui/GameHUD';
import { LiveGigOverlay } from '../src/ui/LiveGigOverlay';
import { SketchbookModal } from '../src/ui/SketchbookModal';
import { TapeSpliceOverlay } from '../src/ui/TapeSpliceOverlay';
import { TitleScreen } from '../src/ui/TitleScreen';

afterEach(cleanup);

describe('UI Components Smoke Tests', () => {
  it('renders TitleScreen with and without autosave and triggers callbacks', () => {
    const onNewGame = vi.fn();
    const onContinue = vi.fn();
    const onOpenChapters = vi.fn();
    const onOpenJukebox = vi.fn();
    const onOpenSettings = vi.fn();

    const { rerender } = render(
      <TitleScreen
        hasAutosave={false}
        onNewGame={onNewGame}
        onContinue={onContinue}
        onOpenChapters={onOpenChapters}
        onOpenJukebox={onOpenJukebox}
        onOpenSettings={onOpenSettings}
      />,
    );

    expect(screen.getByText(/New Game/i)).toBeTruthy();
    expect(screen.queryByText(/Resume tape/i)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /New Game/i }));
    expect(onNewGame).toHaveBeenCalledTimes(1);

    rerender(
      <TitleScreen
        hasAutosave={true}
        onNewGame={onNewGame}
        onContinue={onContinue}
        onOpenChapters={onOpenChapters}
        onOpenJukebox={onOpenJukebox}
        onOpenSettings={onOpenSettings}
      />,
    );

    const continueBtn = screen.getByRole('button', { name: /Continue/i });
    expect(continueBtn).toBeTruthy();
    fireEvent.click(continueBtn);
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it('renders DialogueOverlay for both a linear node and choice options including isRewindInsight', () => {
    const onAdvance = vi.fn();
    const onChooseOption = vi.fn();
    const onHoldRewindStart = vi.fn();
    const onHoldRewindEnd = vi.fn();

    const linearNode: DialogueNode = {
      id: 'node_linear',
      speaker: 'jude',
      mood: 'guarded',
      text: 'The Mercury Comet still smells like October rain.',
      nextNodeId: 'node_next',
    };

    const { rerender } = render(
      <DialogueOverlay
        node={linearNode}
        availableOptions={[]}
        canRewind={true}
        onAdvance={onAdvance}
        onChooseOption={onChooseOption}
        onHoldRewindStart={onHoldRewindStart}
        onHoldRewindEnd={onHoldRewindEnd}
      />,
    );

    expect(screen.getByText('Jude')).toBeTruthy();
    expect(screen.getByText(/Mercury Comet/i)).toBeTruthy();
    const continueBtn = screen.getByRole('button', { name: /Continue/i });
    fireEvent.click(continueBtn);
    expect(onAdvance).toHaveBeenCalledTimes(1);

    const choiceNode: DialogueNode = {
      id: 'node_choices',
      speaker: 'peyton',
      mood: 'vulnerable',
      text: 'What do you tell Cole before soundcheck?',
    };

    const options: DialogueOption[] = [
      {
        id: 'opt_cover',
        text: 'Tell Cole a power tube blew.',
        nextNodeId: 'node_a',
        isMajorChoice: true,
        consequenceHint: 'Protects Jude for now.',
      },
      {
        id: 'opt_rewind_insight',
        text: 'Mention the Tidewater Pawn receipt from Tuesday night.',
        nextNodeId: 'node_b',
        isRewindInsight: true,
      },
    ];

    rerender(
      <DialogueOverlay
        node={choiceNode}
        availableOptions={options}
        canRewind={true}
        onAdvance={onAdvance}
        onChooseOption={onChooseOption}
        onHoldRewindStart={onHoldRewindStart}
        onHoldRewindEnd={onHoldRewindEnd}
      />,
    );

    expect(screen.getByText(/REWIND INSIGHT/i)).toBeTruthy();
    expect(screen.getByText(/Major Choice/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Tidewater Pawn receipt/i }));
    expect(onChooseOption).toHaveBeenCalledWith('opt_rewind_insight');
  });

  it('renders SketchbookModal on default tab and switches across tabs', () => {
    const storyState = createChapterStartState(3);
    const onPlayTrack = vi.fn();
    const onClose = vi.fn();

    render(
      <SketchbookModal
        storyState={storyState}
        currentTrack="october_static"
        onPlayTrack={onPlayTrack}
        onClose={onClose}
      />,
    );

    expect(screen.getByRole('dialog', { name: /Sketchbook/i })).toBeTruthy();
    expect(screen.getByRole('region', { name: /Charcoal Sketches/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /Journal/i }));
    expect(screen.getByRole('region', { name: /Peyton's Journal Entries/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /People/i }));
    expect(screen.getByRole('region', { name: /People of Pinehaven/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /Vinyl Crate/i }));
    expect(screen.getByRole('heading', { name: 'October Static' })).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /Choices/i }));
    expect(screen.getByRole('region', { name: /Major Choices Timeline/i })).toBeTruthy();
  });

  it('renders EndingSummary for endings and handles navigation actions', () => {
    const endings: EndingId[] = [
      'play_the_b_side',
      'rewind_to_october',
      'burn_the_highway',
      'static_forever',
    ];
    const storyState = createChapterStartState(5);
    const onReplayChapters = vi.fn();
    const onReturnToTitle = vi.fn();

    const { rerender } = render(
      <EndingSummary
        endingId={endings[0]}
        storyState={storyState}
        onReplayChapters={onReplayChapters}
        onReturnToTitle={onReturnToTitle}
      />,
    );

    expect(screen.getByText(/Play the B-Side Live/i)).toBeTruthy();

    for (const endingId of endings.slice(1)) {
      rerender(
        <EndingSummary
          endingId={endingId}
          storyState={storyState}
          onReplayChapters={onReplayChapters}
          onReturnToTitle={onReturnToTitle}
        />,
      );
      expect(screen.getByText(/ENDING/i)).toBeTruthy();
    }
  });

  it('renders LiveGigOverlay and allows selecting a setlist song', () => {
    const onSelectSong = vi.fn();
    const onComplete = vi.fn();

    render(<LiveGigOverlay onSelectSong={onSelectSong} onComplete={onComplete} />);

    expect(screen.getByText(/Burn the Feedback/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Burn the Feedback/i }));
    expect(onSelectSong).toHaveBeenCalledWith('burn_the_feedback');
  });

  it('renders TapeSpliceOverlay with frequency dial and splice tracks', () => {
    const onFrequencyChange = vi.fn();
    const onComplete = vi.fn();
    const onCancel = vi.fn();

    render(
      <TapeSpliceOverlay
        onFrequencyChange={onFrequencyChange}
        onComplete={onComplete}
        onCancel={onCancel}
      />,
    );

    expect(screen.getByText(/Track 1 · Leader Cut/i)).toBeTruthy();
    expect(screen.getByText(/Track 2 · Capstan Tension/i)).toBeTruthy();
    expect(screen.getByText(/Track 4 · B-Side Bias/i)).toBeTruthy();
    expect(onFrequencyChange).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Track 1 · Leader Cut/i }));
  });

  it('renders GameHUD and DiegeticPrompts cleanly', () => {
    const state = createInitialStoryState();
    const onTriggerRewindHoldStart = vi.fn();
    const onTriggerRewindHoldEnd = vi.fn();
    const onOpenSketchbook = vi.fn();
    const onOpenPause = vi.fn();
    const onInteract = vi.fn();

    const hotspots: ProjectedHotspot[] = [
      {
        id: 'hs_act1_comet',
        label: "Mom's 1963 Comet",
        action: 'LOOK',
        screenX: 420,
        screenY: 310,
        distance: 2.1,
        isNearest: true,
        isMomentOfCalm: false,
        isExit: false,
        visible: true,
      },
      {
        id: 'hs_act1_calm_porch',
        label: 'Porch Railing',
        action: 'SIT',
        screenX: 180,
        screenY: 220,
        distance: 4.5,
        isNearest: false,
        isMomentOfCalm: true,
        isExit: false,
        visible: true,
      },
    ];

    render(
      <>
        <GameHUD
          act={1}
          actTitle="Golden Hour"
          objective={state.currentObjective}
          canRewind={true}
          rewindCount={2}
          currentTrack="october_static"
          onTriggerRewindHoldStart={onTriggerRewindHoldStart}
          onTriggerRewindHoldEnd={onTriggerRewindHoldEnd}
          onOpenSketchbook={onOpenSketchbook}
          onOpenPause={onOpenPause}
        />
        <DiegeticPrompts hotspots={hotspots} onInteract={onInteract} />
      </>,
    );

    expect(screen.getByText(/Golden Hour/i)).toBeTruthy();
    expect(screen.getByText(/October Static/i)).toBeTruthy();
    expect(screen.getByText(/Mom's 1963 Comet/i)).toBeTruthy();
    expect(screen.getByText(/BREATHE/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Mom's 1963 Comet/i }));
    expect(onInteract).toHaveBeenCalledWith('hs_act1_comet');
  });
});

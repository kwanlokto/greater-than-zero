import { setAudioModeAsync, useAudioPlayer, type AudioPlayer } from 'expo-audio';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useIsFocused } from 'expo-router';
import { useEffect } from 'react';
import { Vibration } from 'react-native';

import type { Cue } from '@/interval-cues';
import { blockPageShown } from '@/phone-notifier';

// An Interval block's clock on the phone: the screen kept awake while it
// runs, and its cues (see interval-cues.ts), a beep through expo-audio and a
// buzz through React Native's Vibration.
//
// A beep ducks other apps' sound, which dips while it plays and comes back
// after, and follows the ringer: on silent or vibrate expo-audio plays
// nothing (playsInSilentMode false), so the buzz alone marks a change, and a
// tick, which only beeps, is quiet. expo-audio's config plugin isn't in
// app.json: it adds the microphone permission and a background playback
// service, and a beep needs neither.

const sounds: Record<Cue, number> = {
  tick: require('../assets/sounds/tick.wav'),
  change: require('../assets/sounds/change.wav'),
  end: require('../assets/sounds/end.wav'),
};

// A change buzzes once, the end three times; a tick only beeps.
const buzzes: Record<Cue, number[] | null> = {
  tick: null,
  change: [0, 400],
  end: [0, 500, 200, 500, 200, 500],
};

let audioModeSet: Promise<void> | undefined;

// Plays a cue, while the screen using it is open: its players are made with
// it and let go when it closes.
export function useCuePlayer(): (cue: Cue) => void {
  const tick = useAudioPlayer(sounds.tick);
  const change = useAudioPlayer(sounds.change);
  const end = useAudioPlayer(sounds.end);

  useEffect(() => {
    audioModeSet ??= setAudioModeAsync({
      playsInSilentMode: false,
      interruptionMode: 'duckOthers',
      shouldPlayInBackground: false,
    }).catch(error => console.warn('Could not set the audio mode', error));
  }, []);

  return (cue: Cue) => {
    const players: Record<Cue, AudioPlayer> = { tick, change, end };
    const player = players[cue];
    // From the start again, as it may have played before.
    void player.seekTo(0).then(() => player.play());
    const buzz = buzzes[cue];
    if (buzz) Vibration.vibrate(buzz);
  };
}

// While the block's page is on screen it marks the end itself, so "Block
// over" stays away (see phone-notifier.ts); off it, on another tab or with
// Notch in the background, the notification does.
export function useBlockPageShown(): void {
  const focused = useIsFocused();
  useEffect(() => (focused ? blockPageShown() : undefined), [focused]);
}

// Keeps the screen on while `on`, so it doesn't lock mid-block.
export function useScreenAwakeWhile(on: boolean, tag: string): void {
  useEffect(() => {
    if (!on) return;
    void activateKeepAwakeAsync(tag).catch(error =>
      console.warn('Could not keep the screen awake', error),
    );
    return () => void deactivateKeepAwake(tag).catch(() => {});
  }, [on, tag]);
}

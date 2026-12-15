# Music in the V9.7 working build

## Island themes

The PADsynth choir and pads, Karplus–Strong harp, felt piano and evolving scores come from PR #62, commit `1e6551f`. Lush replaces only `dreamy`, `cozy` and `morningchimes` (chapters 1, 2 and 4). Their original definitions remain available as `dreamy_classic`, `cozy_classic` and `morningchimes_classic`.

`__musicLush.setStyle('classic'|'lush')` switches those three themes for the session without writing saves. Calling it during chapter 3 or 5 leaves the active player alone.

Lush players use seven-second sine/cosine equal-power fades. A dedicated hall send uses a cached 4.2-second impulse and returns before each player's gain, so retirement and the music and master controls apply to wet and dry audio. Hall nodes disconnect when the player retires. Transitions involving a recording retain their original duration and immediate stop behavior.

Only chapter 3 uses the `nightvoyage` recording from PR #63. Its 2,161,729-byte MP3 has SHA-256 `19a90003e4b3b45c075b4c1da5a81341fddac954397d481e680a6ea3c1a5cb31`. The player applies +8 dB before the shared buses and falls back to synthesis on an HTTP error, decode failure or 15-second timeout. Chapter 5 uses its own `moonlotus` score. Chapter 6 plays `snowlantern`.

## Spring chapter and film

`src/l7-audio.js` registers `springkite` (春风纸鸢) before the game restores the selected level. Its 16-bar D Lydian loop lasts 60 seconds at 64 BPM. Each bar adds a short, overlapping breath of filtered stereo noise. The chapter supplies gust strength through `SpringAudio.setWind()`. Wind, strings, piano, choir and harp all feed the same player output. Pickup, repair, launch, ring and letter effects use `GardenAudio.melody()` or the shared brush voice and SFX bus.

The lazy film chunk loads the level 3 celesta and `src/l7-cutscene-music.js` (春信圆舞曲). The 22-bar D-major waltz retains the melody and 72–80 BPM tempo curve from `scripts/l7-music.py`. The strings swell at 26–34 seconds. The last chord rings across the 52-second film boundary. The old spring recordings remain source references and are omitted from both working packages.

`__l7Score` follows the film clock. Seeking resets the next cue, pausing fades the current voices, and skipping goes straight to the closing two bars. On close, the player restores the previously selected track. The shared `springKite` SAR cue lowers music to 35% of the player's setting, then restores it when the cue ends or the card closes.

## Verification

Run the following from the repository root after rebuilding. The CLI checks use a local server on port 8784 with the checkout under `/xiantu/` and a Playwright session named `healing9`.

```sh
python3 games/healing-game/tests/test_package.py
node games/healing-game/tests/l7-cutscene-music.cjs
node games/healing-game/tests/l7-cutscene-music-browser.cjs
scripts/browser-cli.sh -s=healing9 run-code --filename games/healing-game/tests/music-lush-browser.js
scripts/browser-cli.sh -s=healing9 run-code --filename games/healing-game/tests/nightvoyage-audio-browser.js
scripts/browser-cli.sh -s=healing9 run-code --filename games/healing-game/tests/shared-audio-browser.js
```

The lush test renders the three evolving scores through the real engine, checks peaks, voices, long playback and crossfade, and produces listening copies under ignored `output/playwright/music/`. The spring tests check cue placement, pause, seek, skip, return to the chosen track, slider silence and SAR ducking. Browser checks use fresh contexts. Physical phone playback still needs a separate listening check.

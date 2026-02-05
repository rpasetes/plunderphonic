# plunderphonic

A minimal terminal-based sampler. Record whatever's playing, auto-slice at transients, trigger samples from keyboard.

## Requirements

- macOS
- Bun runtime
- [BlackHole 2ch](https://existential.audio/blackhole/) (virtual audio driver)

## Setup

```bash
# Install BlackHole
brew install blackhole-2ch

# Install dependencies
bun install

# Build Swift audio capture helper
cd swift && ./build.sh && cd ..
```

### Audio Routing

BlackHole is a virtual audio device that lets the app capture system audio. To hear audio AND record it:

1. Open **Audio MIDI Setup** (Spotlight → "Audio MIDI Setup")
2. Click **+** → **Create Multi-Output Device**
3. Check both your output (speakers/headphones) and **BlackHole 2ch**
4. Right-click the Multi-Output Device → **Use This Device For Sound Output**

```bash
# Run the app
bun run dev
```

The app shows BlackHole status on startup — green means ready to record.

## Usage

1. Play audio in your browser (YouTube, SoundCloud, etc.)
2. Press `Space` to start recording
3. Press `Space` again to stop and auto-slice
4. Play slices with keyboard keys (Dvorak layout by default)

### Keyboard Layout (Dvorak)

Home row (slices 1-8):
```
a  o  e  u  h  t  n  s
7  5  3  1  2  4  6  8
```

Upper row (slices 9-16):
```
'  ,  .  p  g  c  r  l
15 13 11  9 10 12 14 16
```

### Controls

| Key | Action |
|-----|--------|
| `Space` | Start/stop recording |
| `Tab` | Play full sample |
| `Esc` | Clear / exit |

## Tech Stack

- Bun + TypeScript
- Ink (React for CLI)
- BlackHole + AVAudioEngine (system audio capture)
- Native onset detection

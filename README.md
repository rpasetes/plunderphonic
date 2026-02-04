# plunderphonic

A minimal terminal-based sampler. Record whatever's playing, auto-slice at transients, trigger samples from keyboard.

## Requirements

- macOS 13+ (for ScreenCaptureKit system audio capture)
- Bun runtime

## Setup

```bash
# Install dependencies
bun install

# Build Swift audio capture helper (optional, required for system audio)
cd swift && ./build.sh && cd ..

# Run the app
bun run dev
```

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
- ScreenCaptureKit (macOS system audio)
- Native onset detection

## Note

On first run, macOS will prompt for screen recording permission (required for system audio capture). The app falls back to generating synthetic audio if system audio is unavailable.

# Broad Street Brawl

Side-scrolling beat 'em up set on a wet Kensington street at night.

Pick one of four Philadelphia mayors — Samuel H. Ashbridge, Frank Rizzo, Wilson Goode, or John F. Street — and clear three waves of ward muscle. The last wave ends on a bigger boss.

## Play

- **A / D** or arrow keys move left and right. **W / S** change lane.
- **J** or **Space** punches. Hits chain if you press again in the recovery window.
- **L** spends a full special meter.
- On a phone, use the D-pad, Punch, and Meter buttons.

Specials:

| Mayor | Special |
| --- | --- |
| Ashbridge | Contract Stamp — gold shock in front of you |
| Rizzo | Nightstick Sweep — wide arc |
| Goode | Delayed Charge — marker, then a bloom. Standing in it hurts you too |
| Street | Office Bug — slows the ward and skims a little health back |

Fighters sometimes drop a cheesesteak, a pretzel, a pipe, or a cheap beer. Best score is saved in the browser.

## Run

```bash
npm install
npm run dev
```

The dev server listens on port 8080.

Sprite sheets and the street background are bundled in `src/game/sheets.ts`, so the fighters still draw after a fresh clone.

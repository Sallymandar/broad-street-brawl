export type MayorId = "ashbridge" | "rizzo" | "goode" | "street";

export type Mayor = {
  id: MayorId;
  name: string;
  years: string;
  blurb: string;
  special: string;
  specialHint: string;
  speed: number;
  damage: number;
  hp: number;
};

export const ROSTER: Mayor[] = [
  {
    id: "ashbridge",
    name: "Samuel H. Ashbridge",
    years: "1899–1903",
    blurb: "Stars and Stripes Sam. The club is policy. The contracts go to friends.",
    special: "Contract Stamp",
    specialHint: "A gold shock stamps everyone in front of you.",
    speed: 200,
    damage: 13,
    hp: 120,
  },
  {
    id: "rizzo",
    name: "Frank Rizzo",
    years: "1972–1980",
    blurb: "Nightstick first. Questions never. Fastest feet on the strip.",
    special: "Nightstick Sweep",
    specialHint: "A wide arc that clears the lane.",
    speed: 250,
    damage: 16,
    hp: 100,
  },
  {
    id: "goode",
    name: "Wilson Goode",
    years: "1984–1992",
    blurb: "Measured steps. Then a delayed charge lights the block.",
    special: "Delayed Charge",
    specialHint: "Drop a marker. It blooms a moment later.",
    speed: 185,
    damage: 12,
    hp: 125,
  },
  {
    id: "street",
    name: "John F. Street",
    years: "2000–2008",
    blurb: "Pay to play. Bug the room and the muscle telegraphs every swing.",
    special: "Office Bug",
    specialHint: "Slow the ward and skim a little health back.",
    speed: 215,
    damage: 11,
    hp: 110,
  },
];

export function mayorById(id: MayorId): Mayor {
  return ROSTER.find((m) => m.id === id) ?? ROSTER[1];
}

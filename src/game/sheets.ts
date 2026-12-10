import { ashbridge } from "./art/ashbridge";
import { rizzo } from "./art/rizzo";
import { goode } from "./art/goode";
import { streetMayor } from "./art/streetMayor";
import { thug } from "./art/thug";
import { pickups } from "./art/pickups";
import { backdrop } from "./art/backdrop";

const sheets = Object.fromEntries([
  ashbridge,
  rizzo,
  goode,
  streetMayor,
  thug,
  pickups,
  backdrop,
]);

export function spriteUrl(src: string): string {
  return sheets[src] ?? src;
}

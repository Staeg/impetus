/** Era 2 cards. `name: [short text, full rule]`. The codex and the card faces both read this. */
import { BIOMES, NAMES } from "../world/biomes";

export const SHAPES: Record<string, [string, string]> = {
  "Glory in War": ["Spoils drawn twice", "After winning a war, this faction draws and plays a second spoils card."],
  "Pyrrhic Defeat": ["Spoils even after losing", "This faction also draws spoils when it loses a war."],
  "Fair Weather Friends": ["Loves the strong, scorns the weak", "Regard gained with factions of greater Power is doubled. Regard lost with factions of lesser Power is doubled."],
  "Hellbound": ["Can never gain Regard", "This faction cannot gain Regard with anyone, whatever the source."],
  "Turn the Other Cheek": ["War clears the air", "After one of its wars resolves, negative Regard with the opponent returns to 0."],
  "Amplified Trade": ["Trade resolves twice", "When this faction plays Trade, it resolves twice."],
  "Amplified Steal": ["Steal resolves twice", "When this faction plays Steal, it resolves twice."],
  "Amplified Expand": ["Expand resolves twice", "When this faction plays Expand, it tries again afterwards on the best place it can reach."],
  "Amplified Change": ["Change resolves twice", "When this faction plays Change, it gains two modifiers."],
  "Globalization": ["Steals from everyone", "Steal reaches every faction, not only neighbours. War is still declared only on neighbours."],
  "Havoc": ["Change reshapes an idol", "Change also turns a random idol on this faction's land into another type."],
  "Unilateral Agreement": ["Trades with those who expand", "Trade gains again from each faction playing Expand, along with Regard."],
  "Special Military Operations": ["Expands into rivals", "Expand may take a neighbour's land without a war."],
};
export const ADAPTS: Record<string, [string, string]> = {
  ...Object.fromEntries(BIOMES.map((b) => [`${NAMES[b]} Devotion`, [`Triple VP from ${NAMES[b]}, half from others`, `VP you gain from the ${NAMES[b]} is tripled. VP from every other faction is halved.`]])),
  "Avatar of Battle": ["Double VP from Battle, half from others", "VP you gain from Battle idols is doubled. VP from other idols is halved."],
  "Avatar of Affluence": ["Double VP from Affluence, half from others", "VP you gain from Affluence idols is doubled. VP from other idols is halved."],
  "Avatar of Sprawl": ["Double VP from Sprawl, half from others", "VP you gain from Sprawl idols is doubled. VP from other idols is halved."],
  "Changer of Ways": ["Swap another card on ejection", "When you are ejected, one more card in the faction's pool is replaced at random."],
  "Battle Blessing": ["Three dice in war", "When you support a side in a war, you add three dice instead of one."],
  "Usurper": ["Full VP from others' idols", "You score full VP from idols on land that worships you, even those you do not own. Their owners still get half."],
};

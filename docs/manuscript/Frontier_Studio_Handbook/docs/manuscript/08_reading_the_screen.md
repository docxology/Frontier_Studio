# Reading the Screen {#sec:screen}

*Teasel hands you the lens and shows you how to hold it: brass ring, glass disc, a small warm core. "It is not a weapon," she says, "and you will not fire it. Look through it." You raise it, and the edges of the world fill in with a gray frame, with a strip of letters along the top and a tiny square of country at the corner, and a name at the bottom with a bar beside it that is mostly dark. "That is how much of this place is yours," she says. "Not much yet."*

A Frontier game shows you very little on top of the world, and what it does show follows the same rule as everything else. The words and marks of the display are drawn through the reveal, so in ground you do not know they are sparse and gray, and in ground you know well they are full colour.

## From above

The top-down view has almost nothing laid over it. When you face something you can act on, a short prompt appears at the bottom of the picture: the interact key, then the action, "F  Read" for a sign, "F  Talk" for a person. If you have rebound the interact key, the prompt still prints the default, F, so go by the key you chose. Everything else is the world.

## On the ground: the heads-up display

The first-person view adds a small display, all of it around the edges so that the middle stays clear:

- **The lens.** In the lower right you hold the lantern-lens: a brass ring around a glass disc. It is a tool for looking closer, for attuning creatures and for lighting beacons, and it is not a weapon.
- **The reticle.** A mark in the middle of the picture shows what you are pointing at. When it rests on something you can act on, the prompt appears just under it.
- **The compass.** A strip along the top shows the direction you are facing, with the letters N, E, S and W at the points of the compass and ticks between them.
- **The corner map.** In the upper left is a small map of the ground around you with north at the top. Tiles you do not know are a gray stipple, and known ones take their region's colour. You are a bright block with a pointer on the side you face.
- **The region and its bar.** At the lower left, the name of the region you are standing in. Beside it a bar divides that region's tiles by stage, with Unseen at the left end and Metallic at the right, and a percentage at its end says how much of the region has reached Mono or better. When the percentage is large and the bar is mostly to the right, the region is yours.

## The window around the game

In the Playtest window a panel to the right of the picture, headed "Reveal here", marks which of the {{STAGE_COUNT}} stages the tile under you is in and gives readings of its exploration, detail, mist, colour and sheen, and a small picture of the whole map. It is a maker's instrument, but it shows what the game thinks of each step you take.

## The pause menu

Press **Tab** or **P** to open the pause menu. On a gamepad it is **Start**, and on a touch screen the **Menu** button. It stops the world while it is open, and it does not open during a battle. It lists {{PAUSE_ENTRIES}} places and one way out ([@tbl:pause]).

: The pause menu's entries and what each does in this version. {#tbl:pause}

| Entry | What it does |
|---|---|
| Party | The creatures you carry, one row each with its level, a swatch of its hue and a bar of its vigor. Choose one to see its stats and moves, and to move it up or down, send it to the store, or release it. |
| Bag | What you hold, with counts. Choose an item to read about it and, if it can be used here, to use it on a creature of your party. |
| Index | Every kind of creature, in order. A kind you have not met is question marks. A kind you have seen shows how well it is known, a kind you hold shows its hue and base stats, and a mastered kind also shows the moves it starts with. |
| World map | Opens a note saying that the world map is not built yet. |
| Save | Opens a note saying that saving from the menu is not built yet; the chapter on saving says what happens instead. |
| Settings | Opens a note saying that the settings screen is not built yet; settings live in a drawer of the studio window. |
| Resume | Back to the game. |

Inside the menu, the arrow keys or **W**, **A**, **S** and **D** move the cursor, **Enter**, **Space** or **E** choose, and **Escape**, **Backspace**, **Tab** or **P** go back one screen. Going back from the first screen closes the menu. A greyed row cannot be chosen, and the cursor skips it. In the party screen the bar is green while a creature is healthy, amber when it is low, and red when it is nearly gone.

## Which of this you have

The studio's Playtest window has everything described in this book. A game exported as a page of its own is deliberately smaller ([@tbl:where]).

: What the studio's Playtest window has, and what an exported game's page has in this version. {#tbl:where}

| Feature | The Playtest window | An exported game's page |
|---|---|---|
| Both views, and V to switch | yes | yes |
| Keyboard, gamepad and mouse look | yes | yes |
| Touch controls | yes | no |
| Dialogue and battles | yes | yes |
| The pulse where a place changes stage | yes | yes |
| The prompt and the heads-up display | yes | no |
| The pause menu: party, bag, index | yes | no |
| Saved games | yes, as an autosave | no |
| Sound | yes | no |
| The settings drawer: keys, comfort, stage marks, volume | yes | no |
| Game language | in the drawer, when the game has more than one | from the page address, as `?lang=` followed by a code |
| Reduced motion | the drawer, starting from the system's choice | the system's choice |

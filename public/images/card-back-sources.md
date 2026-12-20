# Card back references

The images reproduce Pokémon card back artwork, owned by Pokémon / Nintendo / Creatures / GAME FREAK. They are shared layout references, not photographs of a player's individual card. Visible game defects are separately rendered from persisted condition records.

- `card-back-japanese.jpg`: modern Japanese gold-border back. Source: https://github.com/arunbab996/pokemontcg/blob/bd11c3ebde5cc62a39fd0dd6e8047e2a6eca2de1/public/cardback-jp.jpg ; Git blob `1a6a2eb7d0b319dc721fab19c290b58db6d07b4f`. Visually checked before use.
- `card-back-international.jpg`: blue international back used for Traditional Chinese cards. Source: https://github.com/suenz001/ptcg-tw-sim/blob/main/src/lib/assets/pokemon-card-back.jpg ; Git blob `540c0dbf638cd5176a160425fa7c7b32a3abb7ee`. Visually checked before use.

`src/assets/card-back-japanese.webp` is a 452 × 626 preview of the same Japanese reference, bundled for use if the original image request fails. `src/assets/card-back-international.webp` provides the corresponding 452 × 631 preview for the international reference.

Unknown/vintage Japanese expansion codes keep an explicitly labelled game placeholder, since the original Japanese card back is different. Special promotional/double-sided products are not inferred from a generic reference. No claim of per-card backside scans or real physical grading data is made.

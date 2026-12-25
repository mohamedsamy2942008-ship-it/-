# Assets/Players

ضع صور اللاعبين هنا (PNG أو JPG أو WebP).
Place your custom player portrait images here (PNG, JPG, or WebP).

## Naming Convention / تسمية الملفات
Use the player ID from `src/data/roster.ts` (or upload directly from the **PLAYERS** screen or **ADMIN** panel inside the game):
- `titan.png` (or `.jpg` / `.webp`)
- `falcon.png`
- `volt.png`
- `cobra.png`
- `atlas.png`
- `blaze.png`

Adding a new player never requires rewriting the game engine — add an entry to `src/data/roster.ts` (or through the in-game Admin panel) and drop its image into this folder.

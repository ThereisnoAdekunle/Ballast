# Tailguard project rules

Before building or changing UI, read DESIGN.md.

Cut taglines, helper text and secondary labels. If a screen needs them to make sense, fix the layout.

Make the best decision that will elevate all three: the user experience (UX), developer experience (DX), and agent experience (AX) always, without breaking anything.

Before you design anything, find 10 real websites in this niche that look great. Screenshot them and tell me what makes each one work: layout, type, colors and spacing. Save it as DESIGN.md so every page follows it.

Pixel art rendering rules (only if pixel art is used):
1. Nearest-neighbor filtering on every texture.
2. Pick one base resolution and scale by whole numbers.
3. Web: CSS image-rendering: pixelated; canvas imageSmoothingEnabled false.
4. Keep movement math in decimals; round to base pixels only when drawing.
5. One pixel size for the whole game.
6. Don't rotate pixel art at runtime.
7. Pixel fonts at native size, antialiasing off.
8. Verify pixel grid after changes.

Take the AI look out of pages: audit signs of AI slop (purple gradients, glows, gradient text, emoji labels, badges, all-caps wide labels, endless animations, uneven spacing). Direction before changes: Product, Character, World, Focus, Signature. Passes in order: spacing, color, icons, copy, type, layout, details, visuals, motion. Check: swap in another company's product name; if it still makes sense, push World and Signature further.
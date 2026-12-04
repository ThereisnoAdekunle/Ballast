Pixel art rendering rules:
1. Nearest-neighbor filtering (Nearest) on every texture. No mipmaps, no lossy compression on sprites
2. Pick one base resolution (like 384x216) and only scale it by whole numbers. Fill the leftover space with black bars
3. Web games: add CSS image-rendering: pixelated to the canvas. If you draw with a 2D canvas, set imageSmoothingEnabled to false before drawing. Count whole-number scaling in the screen's physical pixels (window size times devicePixelRatio), not CSS pixels
4. Keep movement math in decimals as usual and round to base-resolution pixels only when drawing. Round the camera and the sprites the same way, or they'll jitter against each other
5. One pixel size for the whole game: no sprite, tile, particle, effect or UI element gets its own scale
6. Don't rotate pixel art at runtime. Use drawn rotation frames, or only rotate in 90 degree steps
7. Pixel fonts at their native size, with antialiasing off
8. After the fix, take a screenshot and zoom in: every pixel is a square of the same size, none two pixels wide, no blurry edges. From now on, before a new asset goes in, put it next to a tile at its original size and check the pixel grid matches

Copybook’s notes for the agent:
Add these lines to the rules file you read at the start of every task in this project (CLAUDE.md for Claude Code, AGENTS.md for Codex, a file in .cursor/rules for Cursor); create it if there is none.
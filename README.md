# Plummet

## Short Description

Plummet is a silly browser-based vertical falling game. The player is pushed into a cave by a suspicious guide and must fall as deep as possible while dodging bats and jagged cave-wall protrusions.

The game includes an intro cutscene, randomized obstacles, Infinite Mode, a depth score, a session high score, game over, restart, and simple canvas-drawn visuals.

## Features

- Intro cutscene with simple dialogue and canvas-drawn characters
- Infinite Mode gameplay
- Randomized obstacle generation
- Jagged cave-wall protrusions
- Floating bat hazards
- Depth score during gameplay
- Session high score using browser storage
- Game-over screen
- Restart support
- Simple cartoon-style player animation
- No external libraries

## Controls

- Move left: `A` or `Left Arrow`
- Move right: `D` or `Right Arrow`
- Start: `Enter` or the Start button
- Skip cutscene: `Space` or `Enter`
- Restart after game over: `R`, `Enter`, or the Restart button

## How To Play Locally

1. Download or clone the project files.
2. Make sure these files are in the same folder:
   - `index.html`
   - `style.css`
   - `game.js`
   - `README.md`
3. Open `index.html` in a web browser.
4. Press Start or Enter to begin.

No install step is required.

## How The Game Was Built

Plummet was built with plain HTML, CSS, and JavaScript.

The game uses the HTML canvas for drawing the cave, player, obstacles, intro cutscene, bats, wall rocks, score display, and animations. JavaScript handles the game loop, player movement, collision detection, random obstacle generation, game states, scoring, high score storage, and restart behavior.

The project does not use any external libraries or frameworks.

## What I Learned

- How to organize a small browser game with separate HTML, CSS, and JavaScript files
- How to draw characters, backgrounds, and hazards with the HTML canvas
- How to use game states for title, intro, gameplay, and game-over screens
- How to create randomized obstacles while keeping the game fair
- How to track score and high score in the browser
- How to keep player controls simple and responsive
- How to add a short cutscene without changing the main gameplay loop

## Future Improvements

- Add sound effects and music
- Add more cave hazards
- Add different player costumes
- Add difficulty options
- Add a Story Mode with a real cave bottom
- Add particle effects for falling, impacts, and cave dust
- Add a pause menu
- Save high scores between browser sessions

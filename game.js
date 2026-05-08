// Get the canvas and the drawing tools.
const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const statusText = document.getElementById("statusText");
const depthCounter = document.getElementById("depthCounter");
const highScoreCounter = document.getElementById("highScoreCounter");
const screenPanel = document.getElementById("screenPanel");
const screenTitle = document.getElementById("screenTitle");
const screenMessage = document.getElementById("screenMessage");
const screenInstructions = document.getElementById("screenInstructions");
const startButton = document.getElementById("startButton");

// These values describe the cave area.
const cave = {
  leftWall: 150,
  rightWall: 750,
  wallThickness: 80
};

// The gameState value controls which screen the player is seeing.
// It can be "title", "intro", "playing", or "lost".
let gameState = "title";

// The keys object remembers which movement keys are currently held down.
const keys = {
  left: false,
  right: false
};

// Obstacles are generated fresh each time the game starts.
// Their y values are in "world space", so they can keep going forever.
let obstacles = [];
let nextObstacleY = 650;

let player;
let cameraY;
let depth;
let highScore = Number(sessionStorage.getItem("oopsCaveHighScore")) || 0;
let animationFrameId = null;
let lastFrameTime = 0;
let animationTime = 0;
let introStartTime = 0;

// The intro cutscene is short and can be skipped with Space or Enter.
const introDuration = 8000;
const introDialogue = [
  {
    start: 0,
    end: 3000,
    speaker: "Player",
    text: "This cave tour seems safe. I bet nothing bad will happen to me"
  },
  {
    start: 3000,
    end: 4300,
    speaker: "Guide",
    text: "Oops."
  },
  {
    start: 4300,
    end: 6200,
    speaker: "Player",
    text: "Wait, why did you say oops?"
  },
  {
    start: 6200,
    end: 8000,
    speaker: "Player",
    text: "Fuck you!!!!!"
  }
];

// These movement values are written once so every run uses the same speeds.
// Speeds are based on a normal 60 FPS frame, then scaled in the game loop.
const normalFrameTime = 1000 / 60;
const movementSettings = {
  startingFallSpeed: 2.5,
  gravity: 0.22,
  // Horizontal movement is controlled by sideSpeed and maxSideSpeed.
  // Raise them for snappier left/right movement, or lower them for a floatier feel.
  sideSpeed: 1,
  friction: 0.9,
  maxFallSpeed: 9,
  maxSideSpeed: 9
};

// Pick a random number between two values.
function randomBetween(min, max) {
  return Math.random() * (max - min) + min;
}

// Difficulty slowly rises as the player falls deeper.
// It starts at 0 and reaches 1 after a long fall.
function getDifficulty(worldY) {
  return Math.min(worldY / 9000, 1);
}

// Make one fair random obstacle row.
function createRandomObstacle(worldY) {
  const caveWidth = cave.rightWall - cave.leftWall;
  const difficulty = getDifficulty(worldY);
  const useBat = worldY > 1200 && Math.random() < 0.25 + difficulty * 0.25;

  // The guaranteed open side gets a little smaller later, but never too small.
  const safeGap = 270 - difficulty * 45;

  // Bats are floating hazards. They are smaller than wall rocks so they leave room to dodge.
  if (useBat) {
    const width = randomBetween(88, 128 + difficulty * 28);
    const height = randomBetween(36, 48);

    return {
      type: "bat",
      x: Math.round(randomBetween(cave.leftWall + 28, cave.rightWall - width - 28)),
      y: Math.round(worldY),
      width: Math.round(width),
      height: Math.round(height)
    };
  }

  // Rocks become wider as depth increases, but cannot block the whole cave.
  const minWidth = 150 + difficulty * 70;
  const maxWidth = Math.min(caveWidth - safeGap, 250 + difficulty * 140);
  const width = randomBetween(minWidth, maxWidth);
  const height = randomBetween(32, 48);

  // Wall rocks attach to one cave wall and leave the other side open.
  const safeSide = Math.random() < 0.5 ? "left" : "right";
  const attachedTo = safeSide === "left" ? "right" : "left";
  const x = attachedTo === "left" ? cave.leftWall : cave.rightWall - width;

  return {
    type: "wallRock",
    attachedTo,
    x: Math.round(x),
    y: Math.round(worldY),
    width: Math.round(width),
    height: Math.round(height)
  };
}

// Generate obstacles down to a target depth.
function generateObstaclesAhead(targetY) {
  while (nextObstacleY < targetY) {
    const difficulty = getDifficulty(nextObstacleY);

    // Obstacles are far apart early and get closer together later.
    const minVerticalGap = 330 - difficulty * 90;
    const maxVerticalGap = 500 - difficulty * 120;

    obstacles.push(createRandomObstacle(nextObstacleY));
    nextObstacleY += randomBetween(minVerticalGap, maxVerticalGap);
  }
}

// Start each run with a new controlled-random cave layout.
function createNewObstacleLayout() {
  obstacles = [];
  nextObstacleY = 650;
  generateObstaclesAhead(canvas.height * 4);
}

// Remove obstacles that are far above the camera so the array stays small.
function removeOldObstacles() {
  while (obstacles.length > 0 && obstacles[0].y + obstacles[0].height < cameraY - 300) {
    obstacles.shift();
  }
}

// The high score lasts for the current browser session.
function updateHighScore() {
  if (depth > highScore) {
    highScore = depth;
    sessionStorage.setItem("oopsCaveHighScore", highScore);
  }
}

// Keep both score labels showing the latest numbers.
function updateScoreLabels() {
  depthCounter.textContent = "Depth: " + depth + "m";
  highScoreCounter.textContent = "Best: " + highScore + "m";
}

// Set all game values back to their starting state.
function resetGame() {
  player = {
    x: canvas.width / 2,
    y: 120,
    width: 34,
    height: 44,
    vx: 0,
    vy: movementSettings.startingFallSpeed
  };

  cameraY = 0;
  depth = 0;
  keys.left = false;
  keys.right = false;
  createNewObstacleLayout();
  updateScoreLabels();
}

// Begin the short intro after the title screen.
function startIntro() {
  resetGame();
  gameState = "intro";
  introStartTime = performance.now();
  updateScreen();
}

// Start a fresh run of Infinite Mode.
function startGameplay() {
  resetGame();
  gameState = "playing";
  updateScreen();
}

// Starting from the title or game-over screen always shows the intro first.
function startGame() {
  startIntro();
}

// Restarting after a run also shows the intro again.
function restartGame() {
  startIntro();
}

// Skip the intro and begin falling right away.
function skipIntro() {
  if (gameState === "intro") {
    startGameplay();
  }
}

// Listen for keyboard input.
function handleKeyDown(event) {
  if (
    event.key === "ArrowLeft" ||
    event.key === "ArrowRight" ||
    event.key === "Enter" ||
    event.code === "Space"
  ) {
    event.preventDefault();
  }

  if (gameState === "intro" && (event.key === "Enter" || event.code === "Space")) {
    skipIntro();
    return;
  }

  if (event.key === "Enter" && gameState !== "playing") {
    startGame();
  }

  if (event.key.toLowerCase() === "r" && gameState !== "playing") {
    restartGame();
  }

  if (event.key === "ArrowLeft" || event.key.toLowerCase() === "a") {
    keys.left = true;
  }

  if (event.key === "ArrowRight" || event.key.toLowerCase() === "d") {
    keys.right = true;
  }
}

function handleKeyUp(event) {
  if (event.key === "ArrowLeft" || event.key.toLowerCase() === "a") {
    keys.left = false;
  }

  if (event.key === "ArrowRight" || event.key.toLowerCase() === "d") {
    keys.right = false;
  }
}

// Check if two rectangles are touching.
function rectanglesOverlap(a, b) {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

// Show the right menu text for the current game state.
function updateScreen() {
  updateScoreLabels();

  if (gameState === "title") {
    statusText.textContent = "Press Enter or click Start to begin.";
    screenTitle.textContent = "Plummet";
    screenMessage.textContent = "Infinite Mode: fall as deep as you can.";
    screenInstructions.classList.remove("hidden");
    startButton.textContent = "Start";
    screenPanel.classList.remove("hidden");
  }

  if (gameState === "playing") {
    statusText.textContent = "Avoid rocks and keep falling.";
    screenPanel.classList.add("hidden");
  }

  if (gameState === "intro") {
    statusText.textContent = "Intro... Press Space or Enter to skip.";
    screenPanel.classList.add("hidden");
  }

  if (gameState === "lost") {
    statusText.textContent = "That rock was extremely rude.";
    screenTitle.textContent = "Game Over";
    screenMessage.textContent = "Final depth: " + depth + "m. Best: " + highScore + "m.";
    screenInstructions.classList.add("hidden");
    startButton.textContent = "Restart";
    screenPanel.classList.remove("hidden");
  }
}

// Move the player and check for crashes.
function updateGame(frameScale) {
  if (gameState !== "playing") {
    return;
  }

  // The player can only control left and right movement.
  if (keys.left) {
    player.vx -= movementSettings.sideSpeed * frameScale;
  }

  if (keys.right) {
    player.vx += movementSettings.sideSpeed * frameScale;
  }

  // Gravity is always pulling the player downward.
  // frameScale keeps gravity consistent on fast and slow screens.
  player.vy += movementSettings.gravity * frameScale;
  player.vx *= Math.pow(movementSettings.friction, frameScale);

  // These maximum speeds stop velocity from growing forever.
  player.vx = Math.max(
    -movementSettings.maxSideSpeed,
    Math.min(movementSettings.maxSideSpeed, player.vx)
  );
  player.vy = Math.min(movementSettings.maxFallSpeed, player.vy);

  player.x += player.vx * frameScale;
  player.y += player.vy * frameScale;

  // Keep the player inside the cave walls.
  if (player.x < cave.leftWall) {
    player.x = cave.leftWall;
    player.vx = 0;
  }

  if (player.x + player.width > cave.rightWall) {
    player.x = cave.rightWall - player.width;
    player.vx = 0;
  }

  // Move the camera so the player stays near the top-middle of the screen.
  cameraY = player.y - 190;
  depth = Math.max(depth, Math.floor(player.y / 10));
  updateHighScore();
  updateScoreLabels();

  // Infinite Mode keeps building fair obstacles ahead of the player.
  generateObstaclesAhead(player.y + canvas.height * 3);
  removeOldObstacles();

  // Touching a rock or platform ends the game.
  for (const obstacle of obstacles) {
    if (rectanglesOverlap(player, obstacle)) {
      gameState = "lost";
      updateScreen();
      return;
    }
  }
}

// Draw the cave background. The walls stay mostly solid so hazards are easy to read.
function drawBackground() {
  const centerGlow = ctx.createLinearGradient(0, 0, canvas.width, 0);
  centerGlow.addColorStop(0, "#202b28");
  centerGlow.addColorStop(0.5, "#30413c");
  centerGlow.addColorStop(1, "#202b28");
  ctx.fillStyle = centerGlow;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "#3f493d";
  ctx.fillRect(0, 0, cave.leftWall, canvas.height);
  ctx.fillRect(cave.rightWall, 0, canvas.width - cave.rightWall, canvas.height);

  ctx.fillStyle = "#313a31";
  ctx.fillRect(cave.leftWall - 18, 0, 18, canvas.height);
  ctx.fillRect(cave.rightWall, 0, 18, canvas.height);

  // Thin cracks add cave texture without making striped walls.
  ctx.strokeStyle = "#2c342c";
  ctx.lineWidth = 2;
  for (let y = -160; y < canvas.height + 180; y += 170) {
    const worldY = y + cameraY;
    const leftCrack = 48 + Math.sin(worldY * 0.015) * 12;
    const rightCrack = canvas.width - 58 + Math.cos(worldY * 0.015) * 12;

    ctx.beginPath();
    ctx.moveTo(leftCrack, y);
    ctx.lineTo(leftCrack - 10, y + 26);
    ctx.lineTo(leftCrack + 8, y + 56);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(rightCrack, y + 20);
    ctx.lineTo(rightCrack + 9, y + 50);
    ctx.lineTo(rightCrack - 8, y + 82);
    ctx.stroke();
  }
}

// Draw a jagged rock attached to a cave wall.
// It uses almost the same color as the wall so it feels like part of the cave.
function drawWallRock(obstacle, screenY) {
  const x = obstacle.x;
  const y = screenY;
  const w = obstacle.width;
  const h = obstacle.height;

  ctx.fillStyle = "#465244";
  ctx.beginPath();

  if (obstacle.attachedTo === "left") {
    ctx.moveTo(x, y);
    ctx.lineTo(x + w - 18, y);
    ctx.lineTo(x + w, y + h * 0.25);
    ctx.lineTo(x + w - 10, y + h * 0.55);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x, y + h);
  } else {
    ctx.moveTo(x + w, y);
    ctx.lineTo(x + 18, y);
    ctx.lineTo(x, y + h * 0.28);
    ctx.lineTo(x + 12, y + h * 0.58);
    ctx.lineTo(x, y + h);
    ctx.lineTo(x + w, y + h);
  }

  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#596653";
  ctx.fillRect(x + 10, y + 6, w - 20, 5);
}

// Draw a floating bat hazard. Its wings fill most of the hitbox.
// The lighter outline and purple body keep it visible against the cave.
function drawBat(obstacle, screenY) {
  const x = obstacle.x;
  const y = screenY;
  const w = obstacle.width;
  const h = obstacle.height;
  const centerX = x + w / 2;
  const centerY = y + h / 2;

  ctx.strokeStyle = "#cbb7ff";
  ctx.lineWidth = 3;
  ctx.fillStyle = "#4a3f68";
  ctx.beginPath();
  ctx.moveTo(centerX - 8, centerY);
  ctx.lineTo(x, y + 6);
  ctx.lineTo(x + w * 0.28, y + h - 4);
  ctx.lineTo(centerX - 4, centerY + 8);
  ctx.lineTo(centerX + 4, centerY + 8);
  ctx.lineTo(x + w * 0.72, y + h - 4);
  ctx.lineTo(x + w, y + 6);
  ctx.lineTo(centerX + 8, centerY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#65578a";
  ctx.beginPath();
  ctx.ellipse(centerX, centerY + 2, 12, 15, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#ffe36e";
  ctx.fillRect(centerX - 5, centerY - 2, 3, 3);
  ctx.fillRect(centerX + 2, centerY - 2, 3, 3);
}

// Draw obstacles that are near the camera.
function drawObstacles() {
  for (const obstacle of obstacles) {
    const screenY = obstacle.y - cameraY;

    if (screenY > -80 && screenY < canvas.height + 80) {
      if (obstacle.type === "bat") {
        drawBat(obstacle, screenY);
      } else {
        drawWallRock(obstacle, screenY);
      }
    }
  }
}

// Draw the falling player as a simple head-first cartoon person.
// Math.sin gives the arms and legs a small flailing animation while falling.
function drawPlayer() {
  const screenY = player.y - cameraY;
  const centerX = player.x + player.width / 2;
  const flail = Math.sin(animationTime * 0.012);
  const counterFlail = Math.cos(animationTime * 0.014);

  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Trailing legs at the top of the hitbox.
  ctx.strokeStyle = "#2e3f69";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(centerX - 5, screenY + 17);
  ctx.lineTo(centerX - 14 - flail * 5, screenY + 3 + counterFlail * 3);
  ctx.moveTo(centerX + 5, screenY + 17);
  ctx.lineTo(centerX + 14 - counterFlail * 5, screenY + 3 - flail * 3);
  ctx.stroke();

  // Body and arms point downward to sell the falling pose.
  ctx.strokeStyle = "#e2a84e";
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(centerX, screenY + 12);
  ctx.lineTo(centerX, screenY + 27);
  ctx.stroke();

  ctx.strokeStyle = "#f0c18b";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(centerX - 7, screenY + 22);
  ctx.lineTo(centerX - 16 + counterFlail * 5, screenY + 33 + flail * 4);
  ctx.moveTo(centerX + 7, screenY + 22);
  ctx.lineTo(centerX + 16 + flail * 5, screenY + 33 - counterFlail * 4);
  ctx.stroke();

  // Head is at the bottom because the character is falling head-first.
  ctx.fillStyle = "#f0c18b";
  ctx.beginPath();
  ctx.arc(centerX, screenY + 34, 9, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#513129";
  ctx.beginPath();
  ctx.arc(centerX, screenY + 29, 8, Math.PI, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#161313";
  ctx.fillRect(centerX - 5, screenY + 35, 3, 3);
  ctx.fillRect(centerX + 2, screenY + 35, 3, 3);
}

// Find the cutscene line that should be shown at the current time.
function getIntroLine(cutsceneTime) {
  for (const line of introDialogue) {
    if (cutsceneTime >= line.start && cutsceneTime < line.end) {
      return line;
    }
  }

  return introDialogue[introDialogue.length - 1];
}

// Draw a simple standing version of the player for the intro.
// pushProgress makes the player lean and slide when shoved.
function drawIntroPlayer(x, y, wobble, pushProgress) {
  const lean = pushProgress * 0.45;

  ctx.save();
  ctx.translate(x, y + 26);
  ctx.rotate(lean);
  ctx.translate(-x, -y - 26);

  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  ctx.strokeStyle = "#2e3f69";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(x - 6, y + 32);
  ctx.lineTo(x - 12 - wobble * 2, y + 56);
  ctx.moveTo(x + 6, y + 32);
  ctx.lineTo(x + 12 + wobble * 2, y + 56);
  ctx.stroke();

  ctx.strokeStyle = "#e2a84e";
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(x, y + 8);
  ctx.lineTo(x, y + 34);
  ctx.stroke();

  ctx.strokeStyle = "#f0c18b";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x - 9, y + 16);
  ctx.lineTo(x - 22 - wobble * 3, y + 24);
  ctx.moveTo(x + 9, y + 16);
  ctx.lineTo(x + 22 + wobble * 3, y + 24);
  ctx.stroke();

  ctx.fillStyle = "#f0c18b";
  ctx.beginPath();
  ctx.arc(x, y, 11, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#513129";
  ctx.beginPath();
  ctx.arc(x, y - 5, 10, Math.PI, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#161313";
  ctx.fillRect(x - 5, y + 1, 3, 3);
  ctx.fillRect(x + 3, y + 1, 3, 3);

  ctx.restore();
}

// Draw the evil cartoon guide who causes the accident.
function drawIntroGuide(x, y, pushProgress, targetX) {
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  ctx.strokeStyle = "#2e2340";
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(x, y + 15);
  ctx.lineTo(x, y + 48);
  ctx.stroke();

  ctx.strokeStyle = "#2e2340";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(x - 9, y + 45);
  ctx.lineTo(x - 20, y + 70);
  ctx.moveTo(x + 9, y + 45);
  ctx.lineTo(x + 22, y + 70);
  ctx.stroke();

  // During the shove, one arm reaches into the player.
  ctx.strokeStyle = "#f0c18b";
  ctx.lineWidth = 6;
  const shoveHandX = pushProgress > 0 ? targetX - 18 : x + 34;
  ctx.beginPath();
  ctx.moveTo(x + 10, y + 24);
  ctx.lineTo(shoveHandX, y + 23);
  ctx.moveTo(x - 9, y + 24);
  ctx.lineTo(x - 24, y + 36);
  ctx.stroke();

  ctx.fillStyle = "#98d76f";
  ctx.beginPath();
  ctx.arc(x, y, 17, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#1c1528";
  ctx.fillRect(x - 8, y - 3, 4, 4);
  ctx.fillRect(x + 4, y - 3, 4, 4);

  ctx.strokeStyle = "#1c1528";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - 11, y - 8);
  ctx.lineTo(x - 3, y - 5);
  ctx.moveTo(x + 11, y - 8);
  ctx.lineTo(x + 3, y - 5);
  ctx.stroke();

  // Curly mustache. Naturally suspicious. Deeply qualified tour guide.
  ctx.strokeStyle = "#1c1528";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - 2, y + 6);
  ctx.bezierCurveTo(x - 12, y + 2, x - 18, y + 13, x - 8, y + 13);
  ctx.moveTo(x + 2, y + 6);
  ctx.bezierCurveTo(x + 12, y + 2, x + 18, y + 13, x + 8, y + 13);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(x, y + 10, 6, 0, Math.PI);
  ctx.stroke();
}

// Draw long dialogue over multiple lines so it stays inside the box.
function drawWrappedText(text, x, y, maxWidth, lineHeight) {
  const words = text.split(" ");
  let line = "";

  for (const word of words) {
    const testLine = line + word + " ";

    if (ctx.measureText(testLine).width > maxWidth && line !== "") {
      ctx.fillText(line, x, y);
      line = word + " ";
      y += lineHeight;
    } else {
      line = testLine;
    }
  }

  ctx.fillText(line, x, y);
}

// Draw the current cutscene dialogue in a simple box.
function drawIntroDialogue(cutsceneTime) {
  const line = getIntroLine(cutsceneTime);

  ctx.fillStyle = "rgba(16, 19, 19, 0.82)";
  ctx.fillRect(90, 414, 720, 112);

  ctx.strokeStyle = "#e8bb56";
  ctx.lineWidth = 3;
  ctx.strokeRect(90, 414, 720, 112);

  ctx.fillStyle = "#e8bb56";
  ctx.font = "20px Arial";
  ctx.fillText(line.speaker + ":", 120, 446);

  ctx.fillStyle = "#fff5dc";
  ctx.font = "22px Arial";
  drawWrappedText(line.text, 120, 480, 650, 26);
}

// Draw skip instructions away from the dialogue box.
function drawIntroSkipText() {
  ctx.fillStyle = "rgba(16, 19, 19, 0.72)";
  ctx.fillRect(594, 548, 216, 30);
  ctx.strokeStyle = "#526054";
  ctx.lineWidth = 2;
  ctx.strokeRect(594, 548, 216, 30);
  ctx.fillStyle = "#c9c5b8";
  ctx.font = "16px Arial";
  ctx.fillText("Space / Enter: Skip", 616, 569);
}

// Update the intro timer and move into gameplay when the cutscene ends.
function updateIntro() {
  if (gameState !== "intro") {
    return;
  }

  if (animationTime - introStartTime >= introDuration) {
    startGameplay();
  }
}

// Draw the short intro cutscene before the fall begins.
function drawIntroCutscene() {
  const cutsceneTime = animationTime - introStartTime;
  const approachProgress = Math.max(0, Math.min((cutsceneTime - 2500) / 2100, 1));
  const pushProgress = Math.max(0, Math.min((cutsceneTime - 4600) / 1900, 1));
  const shoveJolt = pushProgress > 0 && pushProgress < 0.28 ? Math.sin(pushProgress * Math.PI * 8) * 6 : 0;
  const wobble = Math.sin(animationTime * 0.02);
  const playerX = 356 + pushProgress * 165 + shoveJolt;
  const playerY = 286 + pushProgress * 95;
  const guideX = 205 + approachProgress * 105 + pushProgress * 45;

  ctx.fillStyle = "#93b994";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "#56725a";
  ctx.fillRect(0, 360, canvas.width, 240);

  ctx.fillStyle = "#202b28";
  ctx.beginPath();
  ctx.ellipse(575, 314, 160, 190, 0, Math.PI, Math.PI * 2);
  ctx.lineTo(735, 600);
  ctx.lineTo(415, 600);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#3f493d";
  ctx.beginPath();
  ctx.ellipse(575, 320, 210, 220, 0, Math.PI, Math.PI * 2);
  ctx.lineTo(785, 600);
  ctx.lineTo(365, 600);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#1f2926";
  ctx.beginPath();
  ctx.ellipse(575, 330, 135, 165, 0, Math.PI, Math.PI * 2);
  ctx.lineTo(710, 600);
  ctx.lineTo(440, 600);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#e8bb56";
  ctx.font = "22px Arial";
  ctx.fillText("Definitely Safe Cave Tour", 105, 92);

  drawIntroGuide(guideX, 306, pushProgress, playerX);
  drawIntroPlayer(playerX, playerY, wobble + pushProgress * 2, pushProgress);

  if (pushProgress > 0.55) {
    ctx.fillStyle = "rgba(255, 245, 220, 0.7)";
    ctx.font = "28px Arial";
    ctx.fillText("whoops", playerX - 30, playerY - 48);
  }

  drawIntroDialogue(cutsceneTime);
  drawIntroSkipText();
}

// Draw the score counters on the canvas during gameplay.
function drawInterface() {
  if (gameState !== "playing") {
    return;
  }

  ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
  ctx.fillRect(16, 16, 150, 72);

  ctx.fillStyle = "#fff5dc";
  ctx.font = "20px Arial";
  ctx.fillText("Depth: " + depth + "m", 28, 45);
  ctx.fillText("Best: " + highScore + "m", 28, 73);
}

// This is the main game loop. The timestamp lets movement stay consistent.
function gameLoop(timestamp) {
  animationTime = timestamp;
  const elapsedTime = timestamp - lastFrameTime;
  lastFrameTime = timestamp;

  // Clamp the frame scale so returning from a paused tab does not cause a huge jump.
  const frameScale = Math.min(elapsedTime / normalFrameTime, 2);

  if (gameState === "intro") {
    updateIntro();

    if (gameState === "intro") {
      drawIntroCutscene();
    }
  } else {
    updateGame(frameScale);
    drawBackground();
    drawObstacles();
    drawPlayer();
    drawInterface();
  }

  animationFrameId = requestAnimationFrame(gameLoop);
}

// Start the animation loop once. Restarts reset game values, not the loop itself.
function startGameLoop() {
  if (animationFrameId !== null) {
    return;
  }

  lastFrameTime = performance.now();
  animationFrameId = requestAnimationFrame(gameLoop);
}

window.addEventListener("keydown", handleKeyDown);
window.addEventListener("keyup", handleKeyUp);
startButton.addEventListener("click", startGame);

resetGame();
updateScreen();
startGameLoop();

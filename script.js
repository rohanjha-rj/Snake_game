    // Game constants
        const GRID_SIZE = 20;
        const INITIAL_SPEED = 150; // ms per move
        const SPEED_INCREMENT = 0.2;
        const MAX_SPEED_MULTIPLIER = 3;
        const POWER_UP_DURATION = 5000; // 5 seconds
        const SPECIAL_POWER_UP_DURATION = 10000; // 10 seconds
        const POWER_UP_SPAWN_CHANCE = 0.03; // 3% chance per frame
        const FOOD_FOR_SPECIAL = 5; // Number of foods to collect for special power-up
        const COMBO_TIME_WINDOW = 3000; // 3 seconds to maintain combo

        // Game state
        let gameState = {
            score: 0,
            highScore: localStorage.getItem('snakeHighScore') || 0,
            level: 1,
            snakeLength: 3,
            isRunning: false,
            isPaused: false,
            gameOver: false,
            speedMultiplier: 1,
            consecutiveMoves: 0,
            foodCount: 0,
            lives: 3,
            gameTime: 0,
            lastFoodTime: 0,
            combo: 1,
            achievements: {
                10: false,
                50: false,
                100: false,
                250: false,
                500: false
            },
            powerUps: {
                speedBoost: { active: false, timer: 0 },
                slowMotion: { active: false, timer: 0 },
                invincible: { active: false, timer: 0 },
                scoreMultiplier: { active: false, timer: 0 },
                shrink: { active: false, timer: 0 },
                magnet: { active: false, timer: 0 },
                ghost: { active: false, timer: 0 },
                bomb: { active: false, timer: 0 },
                portal: { active: false, timer: 0 },
                freeze: { active: false, timer: 0 },
                double: { active: false, timer: 0 }
            },
            specialPowerUp: { active: false, type: null, timer: 0, position: null },
            theme: 'dark',
            difficulty: 'easy',
            leaderboard: JSON.parse(localStorage.getItem('snakeLeaderboard')) || [],
            frozenObstacles: false
        };

        // Game classes
        class Snake {
            constructor() {
                this.reset();
            }

            reset() {
                // Start with 3 segments
                this.body = [
                    { x: 10, y: 10 },
                    { x: 9, y: 10 },
                    { x: 8, y: 10 }
                ];
                this.direction = { x: 1, y: 0 };
                this.nextDirection = { x: 1, y: 0 };
                this.growPending = 0;
                this.baseSize = 3; // For shrink power-up
            }

            update() {
                // Update direction
                this.direction = { ...this.nextDirection };

                // Don't move if no direction is set
                if (this.direction.x === 0 && this.direction.y === 0) {
                    return;
                }

                // Calculate new head position
                const head = { ...this.body[0] };
                head.x += this.direction.x;
                head.y += this.direction.y;

                // Add new head to body
                this.body.unshift(head);

                // Remove tail if not growing
                if (this.growPending > 0) {
                    this.growPending--;
                } else {
                    // If shrink power-up is active, remove more segments
                    if (gameState.powerUps.shrink.active && this.body.length > this.baseSize) {
                        // Remove 2 segments instead of 1
                        this.body.pop();
                        if (this.body.length > this.baseSize) {
                            this.body.pop();
                        }
                    } else {
                        this.body.pop();
                    }
                }

                // Update game state
                gameState.snakeLength = this.body.length;
                document.getElementById('length').textContent = gameState.snakeLength;
            }

            grow() {
                this.growPending += 1;
            }

            shrink() {
                // Reduce snake size but keep at least 1 segment
                if (this.body.length > 1) {
                    const segmentsToRemove = Math.min(3, this.body.length - 1);
                    this.body.splice(this.body.length - segmentsToRemove, segmentsToRemove);
                    gameState.snakeLength = this.body.length;
                    document.getElementById('length').textContent = gameState.snakeLength;
                }
            }

            setDirection(newDirection) {
                // Prevent 180-degree turns
                if (
                    (this.direction.x === 0 && newDirection.x !== 0) ||
                    (this.direction.y === 0 && newDirection.y !== 0)
                ) {
                    this.nextDirection = newDirection;
                }
            }

            checkCollision(boardWidth, boardHeight, obstacles) {
                const head = this.body[0];
                
                // Wall collision (unless invincible)
                if (!gameState.powerUps.invincible.active) {
                    if (
                        head.x < 0 || 
                        head.x >= boardWidth || 
                        head.y < 0 || 
                        head.y >= boardHeight
                    ) {
                        return true;
                    }
                } else {
                    // Wrap around if invincible
                    if (head.x < 0) head.x = boardWidth - 1;
                    if (head.x >= boardWidth) head.x = 0;
                    if (head.y < 0) head.y = boardHeight - 1;
                    if (head.y >= boardHeight) head.y = 0;
                }

                // Self collision (unless invincible)
                if (!gameState.powerUps.invincible.active) {
                    for (let i = 1; i < this.body.length; i++) {
                        if (head.x === this.body[i].x && head.y === this.body[i].y) {
                            return true;
                        }
                    }
                }

                // Obstacle collision (unless invincible or ghost or frozen)
                if (!gameState.powerUps.invincible.active && !gameState.powerUps.ghost.active && !gameState.frozenObstacles) {
                    for (const obstacle of obstacles) {
                        if (head.x === obstacle.x && head.y === obstacle.y) {
                            return true;
                        }
                    }
                }

                return false;
            }
        }

        class Food {
            constructor() {
                this.position = { x: 0, y: 0 };
                this.respawn();
            }

            respawn(snakeBody = [], obstacles = []) {
                let newPosition;
                let positionIsValid = false;
                
                // Keep generating positions until we find one not occupied by the snake or obstacles
                while (!positionIsValid) {
                    newPosition = {
                        x: Math.floor(Math.random() * (canvas.width / GRID_SIZE)),
                        y: Math.floor(Math.random() * (canvas.height / GRID_SIZE))
                    };
                    
                    positionIsValid = true;
                    
                    // Check snake collision
                    for (const segment of snakeBody) {
                        if (segment.x === newPosition.x && segment.y === newPosition.y) {
                            positionIsValid = false;
                            break;
                        }
                    }
                    
                    // Check obstacle collision
                    for (const obstacle of obstacles) {
                        if (obstacle.x === newPosition.x && obstacle.y === newPosition.y) {
                            positionIsValid = false;
                            break;
                        }
                    }
                }
                
                this.position = newPosition;
            }
        }

        class Obstacle {
            constructor(x, y) {
                this.x = x;
                this.y = y;
                this.type = 'static'; // Can be 'static' or 'moving'
                this.direction = Math.random() > 0.5 ? 1 : -1; // For moving obstacles
            }

            update() {
                // Only update moving obstacles
                if (this.type === 'moving' && !gameState.frozenObstacles) {
                    // Simple movement pattern for moving obstacles
                    this.x += this.direction;
                    
                    // Bounce off walls
                    if (this.x <= 0 || this.x >= canvas.width / GRID_SIZE - 1) {
                        this.direction *= -1;
                    }
                }
            }
        }

        class PowerUp {
            constructor(type) {
                this.type = type;
                this.position = { x: 0, y: 0 };
                this.active = false;
                this.colors = {
                    speedBoost: '#ff6b6b',
                    slowMotion: '#4ecdc4',
                    invincible: '#ffe66d',
                    scoreMultiplier: '#ff9ff3',
                    shrink: '#a29bfe',
                    magnet: '#fd79a8',
                    ghost: '#81ecec',
                    bomb: '#e17055',
                    portal: '#a55eea',
                    freeze: '#45aaf2',
                    double: '#f7b731'
                };
            }

            spawn(snakeBody, foodPosition, obstacles = []) {
                let newPosition;
                let positionIsValid = false;
                
                // Keep generating positions until we find one not occupied by the snake, food, or obstacles
                while (!positionIsValid) {
                    newPosition = {
                        x: Math.floor(Math.random() * (canvas.width / GRID_SIZE)),
                        y: Math.floor(Math.random() * (canvas.height / GRID_SIZE))
                    };
                    
                    positionIsValid = true;
                    
                    // Check snake collision
                    for (const segment of snakeBody) {
                        if (segment.x === newPosition.x && segment.y === newPosition.y) {
                            positionIsValid = false;
                            break;
                        }
                    }
                    
                    // Check food collision
                    if (foodPosition && foodPosition.x === newPosition.x && foodPosition.y === newPosition.y) {
                        positionIsValid = false;
                    }
                    
                    // Check obstacle collision
                    for (const obstacle of obstacles) {
                        if (obstacle.x === newPosition.x && obstacle.y === newPosition.y) {
                            positionIsValid = false;
                            break;
                        }
                    }
                }
                
                this.position = newPosition;
                this.active = true;
            }

            collect() {
                this.active = false;
                
                // Apply power-up effect
                switch (this.type) {
                    case 'speedBoost':
                        gameState.powerUps.speedBoost.active = true;
                        gameState.powerUps.speedBoost.timer = POWER_UP_DURATION;
                        break;
                    case 'slowMotion':
                        gameState.powerUps.slowMotion.active = true;
                        gameState.powerUps.slowMotion.timer = POWER_UP_DURATION;
                        break;
                    case 'invincible':
                        gameState.powerUps.invincible.active = true;
                        gameState.powerUps.invincible.timer = POWER_UP_DURATION;
                        break;
                    case 'scoreMultiplier':
                        gameState.powerUps.scoreMultiplier.active = true;
                        gameState.powerUps.scoreMultiplier.timer = POWER_UP_DURATION;
                        break;
                    case 'shrink':
                        gameState.powerUps.shrink.active = true;
                        gameState.powerUps.shrink.timer = POWER_UP_DURATION;
                        snake.shrink();
                        break;
                    case 'magnet':
                        gameState.powerUps.magnet.active = true;
                        gameState.powerUps.magnet.timer = POWER_UP_DURATION;
                        break;
                    case 'ghost':
                        gameState.powerUps.ghost.active = true;
                        gameState.powerUps.ghost.timer = POWER_UP_DURATION;
                        break;
                    case 'bomb':
                        gameState.powerUps.bomb.active = true;
                        gameState.powerUps.bomb.timer = POWER_UP_DURATION;
                        activateBomb();
                        break;
                    case 'portal':
                        gameState.powerUps.portal.active = true;
                        gameState.powerUps.portal.timer = POWER_UP_DURATION;
                        activatePortal();
                        break;
                    case 'freeze':
                        gameState.powerUps.freeze.active = true;
                        gameState.powerUps.freeze.timer = POWER_UP_DURATION;
                        activateFreeze();
                        break;
                    case 'double':
                        gameState.powerUps.double.active = true;
                        gameState.powerUps.double.timer = POWER_UP_DURATION;
                        break;
                }
                
                updatePowerUpIndicator();
            }

            update(deltaTime) {
                if (this.active) {
                    // Power-up blinking effect
                    this.blinkTimer = (this.blinkTimer || 0) + deltaTime;
                    if (this.blinkTimer > 500) {
                        this.blinkTimer = 0;
                        this.visible = !this.visible;
                    }
                }
            }
        }

        // Game elements
        let canvas, ctx, miniMapCanvas, miniMapCtx;
        let snake, food;
        let obstacles = [];
        let powerUps = [];
        let lastUpdateTime = 0;
        let moveInterval = INITIAL_SPEED;
        let lastMoveTime = 0;
        let gameStartTime = 0;

        // Initialize game
        function init() {
            canvas = document.getElementById('game-canvas');
            ctx = canvas.getContext('2d');
            
            miniMapCanvas = document.getElementById('mini-map-canvas');
            miniMapCtx = miniMapCanvas.getContext('2d');
            
            // Set canvas size
            resizeCanvas();
            window.addEventListener('resize', resizeCanvas);
            
            // Initialize game objects
            snake = new Snake();
            food = new Food();
            
            // Initialize obstacles
            generateObstacles();
            
            // Initialize power-ups
            const powerUpTypes = ['speedBoost', 'slowMotion', 'invincible', 'scoreMultiplier', 'shrink', 'magnet', 'ghost', 'bomb', 'portal', 'freeze', 'double'];
            powerUps = powerUpTypes.map(type => new PowerUp(type));
            
            // Set up event listeners
            setupEventListeners();
            
            // Initialize high score display
            document.getElementById('high-score').textContent = gameState.highScore;
            
            // Initialize achievements
            loadAchievements();
            
            // Initialize leaderboard
            updateLeaderboard();
            
            // Start game loop
            requestAnimationFrame(gameLoop);
        }

        function resizeCanvas() {
            const container = document.querySelector('.game-board');
            const size = Math.min(container.clientWidth, container.clientHeight);
            canvas.width = size;
            canvas.height = size;
            
            // Redraw if game is running
            if (gameState.isRunning && !gameState.gameOver) {
                draw();
            }
        }

        function generateObstacles() {
            obstacles = [];
            const boardWidth = canvas.width / GRID_SIZE;
            const boardHeight = canvas.height / GRID_SIZE;
            
            // Generate obstacles based on level and difficulty
            let obstacleCount;
            let movingObstacleChance;
            
            switch(gameState.difficulty) {
                case 'easy':
                    obstacleCount = Math.min(3 + gameState.level, 15);
                    movingObstacleChance = 0.1;
                    break;
                case 'medium':
                    obstacleCount = Math.min(5 + gameState.level * 1.5, 20);
                    movingObstacleChance = 0.2;
                    break;
                case 'hard':
                    obstacleCount = Math.min(8 + gameState.level * 2, 25);
                    movingObstacleChance = 0.3;
                    break;
            }
            
            for (let i = 0; i < obstacleCount; i++) {
                let newObstacle;
                let positionIsValid = false;
                
                // Keep generating positions until we find one not occupied by the snake or food
                while (!positionIsValid) {
                    newObstacle = new Obstacle(
                        Math.floor(Math.random() * boardWidth),
                        Math.floor(Math.random() * boardHeight)
                    );
                    
                    // Determine if this obstacle should be moving
                    if (Math.random() < movingObstacleChance && gameState.level > 2) {
                        newObstacle.type = 'moving';
                    }
                    
                    positionIsValid = true;
                    
                    // Check snake collision
                    for (const segment of snake.body) {
                        if (segment.x === newObstacle.x && segment.y === newObstacle.y) {
                            positionIsValid = false;
                            break;
                        }
                    }
                    
                    // Check food collision
                    if (food.position.x === newObstacle.x && food.position.y === newObstacle.y) {
                        positionIsValid = false;
                    }
                    
                    // Check other obstacles collision
                    for (const obstacle of obstacles) {
                        if (obstacle.x === newObstacle.x && obstacle.y === newObstacle.y) {
                            positionIsValid = false;
                            break;
                        }
                    }
                }
                
                obstacles.push(newObstacle);
            }
        }

        function setupEventListeners() {
            // Keyboard controls
            document.addEventListener('keydown', handleKeyPress);
            
            // Button controls
            document.getElementById('start-button').addEventListener('click', startGame);
            document.getElementById('pause-button').addEventListener('click', togglePause);
            document.getElementById('reset-button').addEventListener('click', resetGame);
            document.getElementById('restart-button').addEventListener('click', resetGame);
            
            // Theme toggle
            document.getElementById('theme-toggle').addEventListener('click', toggleTheme);
            
            // Difficulty buttons
            document.querySelectorAll('.difficulty-btn').forEach(btn => {
                btn.addEventListener('click', function() {
                    document.querySelectorAll('.difficulty-btn').forEach(b => b.classList.remove('active'));
                    this.classList.add('active');
                    gameState.difficulty = this.dataset.difficulty;
                    if (gameState.isRunning) {
                        generateObstacles();
                    }
                });
            });
            
            // Mobile controls
            const mobileControls = document.querySelectorAll('.mobile-controls button');
            mobileControls.forEach(button => {
                button.addEventListener('click', () => {
                    const direction = button.classList[0];
                    handleDirectionChange(direction);
                });
            });
        }

        function handleKeyPress(e) {
            if (gameState.isPaused || gameState.gameOver) return;
            
            switch (e.key) {
                case 'ArrowUp':
                case 'w':
                case 'W':
                    handleDirectionChange('up');
                    break;
                case 'ArrowDown':
                case 's':
                case 'S':
                    handleDirectionChange('down');
                    break;
                case 'ArrowLeft':
                case 'a':
                case 'A':
                    handleDirectionChange('left');
                    break;
                case 'ArrowRight':
                case 'd':
                case 'D':
                    handleDirectionChange('right');
                    break;
                case ' ':
                    // Space bar toggles pause
                    togglePause();
                    break;
            }
        }

        function handleDirectionChange(direction) {
            if (!gameState.isRunning || gameState.isPaused) return;
            
            switch (direction) {
                case 'up':
                    snake.setDirection({ x: 0, y: -1 });
                    break;
                case 'down':
                    snake.setDirection({ x: 0, y: 1 });
                    break;
                case 'left':
                    snake.setDirection({ x: -1, y: 0 });
                    break;
                case 'right':
                    snake.setDirection({ x: 1, y: 0 });
                    break;
            }
        }

        function toggleTheme() {
            if (gameState.theme === 'dark') {
                gameState.theme = 'light';
                document.body.setAttribute('data-theme', 'light');
                document.getElementById('theme-toggle').textContent = '🌞';
            } else {
                gameState.theme = 'dark';
                document.body.setAttribute('data-theme', 'dark');
                document.getElementById('theme-toggle').textContent = '🌓';
            }
        }

        function startGame() {
            if (!gameState.isRunning) {
                gameState.isRunning = true;
                gameState.gameOver = false;
                gameStartTime = Date.now();
                document.getElementById('game-over').style.display = 'none';
                
                // Update button text
                document.getElementById('start-button').textContent = 'RESTART GAME';
            }
        }

        function togglePause() {
            if (gameState.isRunning && !gameState.gameOver) {
                gameState.isPaused = !gameState.isPaused;
                document.getElementById('pause-button').textContent = 
                    gameState.isPaused ? 'RESUME' : 'PAUSE';
            }
        }

        function resetGame() {
            // Update high score if needed
            if (gameState.score > gameState.highScore) {
                gameState.highScore = gameState.score;
                localStorage.setItem('snakeHighScore', gameState.highScore);
            }
            
            // Update leaderboard
            updateLeaderboardWithCurrentScore();
            
            // Reset game state
            gameState = {
                score: 0,
                highScore: gameState.highScore,
                level: 1,
                snakeLength: 3,
                isRunning: false,
                isPaused: false,
                gameOver: false,
                speedMultiplier: 1,
                consecutiveMoves: 0,
                foodCount: 0,
                lives: 3,
                gameTime: 0,
                lastFoodTime: 0,
                combo: 1,
                achievements: gameState.achievements, // Keep achievements
                powerUps: {
                    speedBoost: { active: false, timer: 0 },
                    slowMotion: { active: false, timer: 0 },
                    invincible: { active: false, timer: 0 },
                    scoreMultiplier: { active: false, timer: 0 },
                    shrink: { active: false, timer: 0 },
                    magnet: { active: false, timer: 0 },
                    ghost: { active: false, timer: 0 },
                    bomb: { active: false, timer: 0 },
                    portal: { active: false, timer: 0 },
                    freeze: { active: false, timer: 0 },
                    double: { active: false, timer: 0 }
                },
                specialPowerUp: { active: false, type: null, timer: 0, position: null },
                theme: gameState.theme, // Keep theme
                difficulty: gameState.difficulty, // Keep difficulty
                leaderboard: gameState.leaderboard, // Keep leaderboard
                frozenObstacles: false
            };
            
            // Reset UI
            document.getElementById('score').textContent = '0';
            document.getElementById('level').textContent = '1';
            document.getElementById('length').textContent = '3';
            document.getElementById('food-count').textContent = '0';
            document.getElementById('lives').textContent = '3';
            document.getElementById('combo').textContent = '1x';
            document.getElementById('time').textContent = '0';
            document.getElementById('combo-fill').style.width = '0%';
            document.getElementById('combo-text').textContent = 'NO COMBO';
            document.getElementById('level-progress').textContent = '0%';
            document.getElementById('level-progress-bar').style.width = '0%';
            document.getElementById('high-score').textContent = gameState.highScore;
            document.getElementById('pause-button').textContent = 'PAUSE';
            document.getElementById('start-button').textContent = 'START GAME';
            document.getElementById('game-over').style.display = 'none';
            updatePowerUpIndicator();
            
            // Reset game objects
            snake.reset();
            food.respawn();
            generateObstacles();
            powerUps.forEach(powerUp => powerUp.active = false);
            gameState.specialPowerUp.active = false;
            
            // Reset game timing
            moveInterval = INITIAL_SPEED;
            lastMoveTime = 0;
            gameStartTime = 0;
        }

        function gameLoop(timestamp) {
            if (!lastUpdateTime) lastUpdateTime = timestamp;
            const deltaTime = timestamp - lastUpdateTime;
            lastUpdateTime = timestamp;
            
            // Update game state if running and not paused
            if (gameState.isRunning && !gameState.isPaused) {
                update(timestamp, deltaTime);
            }
            
            // Always draw
            draw();
            drawMiniMap();
            
            // Continue game loop
            requestAnimationFrame(gameLoop);
        }

        function update(timestamp, deltaTime) {
            // Update game time
            if (gameStartTime > 0) {
                gameState.gameTime = Math.floor((Date.now() - gameStartTime) / 1000);
                document.getElementById('time').textContent = gameState.gameTime;
            }
            
            // Update obstacles
            updateObstacles(deltaTime);
            
            // Update combo timer
            updateCombo(deltaTime);
            
            // Update power-up timers
            updatePowerUps(deltaTime);
            
            // Update special power-up timer
            updateSpecialPowerUp(deltaTime);
            
            // Calculate current move interval based on speed multiplier and power-ups
            let currentMoveInterval = moveInterval / gameState.speedMultiplier;
            
            // Apply power-up effects to speed
            if (gameState.powerUps.speedBoost.active) {
                currentMoveInterval *= 0.5; // Double speed
            }
            if (gameState.powerUps.slowMotion.active) {
                currentMoveInterval *= 2; // Half speed
            }
            
            // Move snake at appropriate interval
            if (timestamp - lastMoveTime > currentMoveInterval) {
                snake.update();
                lastMoveTime = timestamp;
                
                // Check for collisions
                if (snake.checkCollision(canvas.width / GRID_SIZE, canvas.height / GRID_SIZE, obstacles)) {
                    loseLife();
                    return;
                }
                
                // Check for food collision
                const head = snake.body[0];
                let foodCollected = false;
                
                // Check for magnet effect
                if (gameState.powerUps.magnet.active) {
                    // If magnet is active, check if food is within 3 tiles
                    const dx = Math.abs(head.x - food.position.x);
                    const dy = Math.abs(head.y - food.position.y);
                    if (dx <= 3 && dy <= 3) {
                        // Move food one step closer to snake
                        if (food.position.x < head.x) food.position.x++;
                        else if (food.position.x > head.x) food.position.x--;
                        
                        if (food.position.y < head.y) food.position.y++;
                        else if (food.position.y > head.y) food.position.y--;
                    }
                }
                
                if (head.x === food.position.x && head.y === food.position.y) {
                    foodCollected = true;
                    // Update combo
                    updateComboOnFoodCollection();
                    
                    // Increase score
                    let points = 10 * gameState.level * gameState.combo;
                    
                    // Apply score multiplier if active
                    if (gameState.powerUps.scoreMultiplier.active) {
                        points *= 2;
                    }
                    
                    // Apply double points if active
                    if (gameState.powerUps.double.active) {
                        points *= 2;
                    }
                    
                    // Bonus for consecutive moves without turning
                    if (gameState.consecutiveMoves > 5) {
                        points += Math.floor(gameState.consecutiveMoves / 5) * 5;
                    }
                    
                    gameState.score += points;
                    document.getElementById('score').textContent = gameState.score;
                    
                    // Update level progress
                    updateLevelProgress();
                    
                    // Check achievements
                    checkAchievements();
                    
                    // Grow snake
                    snake.grow();
                    
                    // Increase food count
                    gameState.foodCount++;
                    document.getElementById('food-count').textContent = gameState.foodCount;
                    
                    // Respawn food
                    food.respawn(snake.body, obstacles);
                    
                    // Increase consecutive moves counter
                    gameState.consecutiveMoves++;
                    
                    // Check for level up
                    if (gameState.score >= gameState.level * 100) {
                        levelUp();
                    }
                    
                    // Check for special power-up spawn
                    if (gameState.foodCount >= FOOD_FOR_SPECIAL && !gameState.specialPowerUp.active) {
                        spawnSpecialPowerUp();
                        gameState.foodCount = 0;
                        document.getElementById('food-count').textContent = gameState.foodCount;
                    }
                    
                    // Chance to spawn regular power-up
                    if (Math.random() < POWER_UP_SPAWN_CHANCE && !gameState.specialPowerUp.active) {
                        spawnRandomPowerUp();
                    }
                } else {
                    // Reset consecutive moves if no food was eaten
                    gameState.consecutiveMoves = 0;
                }
                
                // Update power-ups
                powerUps.forEach(powerUp => {
                    if (powerUp.active && (!powerUp.hasOwnProperty('visible') || powerUp.visible)) {
                        // Check for power-up collision
                        if (head.x === powerUp.position.x && head.y === powerUp.position.y) {
                            powerUp.collect();
                        }
                        
                        powerUp.update(deltaTime);
                    }
                });
                
                // Check for special power-up collision
                if (gameState.specialPowerUp.active && head.x === gameState.specialPowerUp.position.x && head.y === gameState.specialPowerUp.position.y) {
                    collectSpecialPowerUp();
                }
            }
        }

        function updateObstacles(deltaTime) {
            // Update moving obstacles
            if (!gameState.frozenObstacles) {
                obstacles.forEach(obstacle => {
                    obstacle.update();
                });
            }
        }

        function updateLevelProgress() {
            const progress = Math.min(100, (gameState.score / (gameState.level * 100)) * 100);
            document.getElementById('level-progress').textContent = Math.floor(progress) + '%';
            document.getElementById('level-progress-bar').style.width = progress + '%';
        }

        function updateCombo(deltaTime) {
            // Decrease combo if too much time has passed since last food
            if (gameState.lastFoodTime > 0 && Date.now() - gameState.lastFoodTime > COMBO_TIME_WINDOW) {
                gameState.combo = Math.max(1, gameState.combo - 0.1);
                document.getElementById('combo').textContent = gameState.combo.toFixed(1) + 'x';
                
                // Update combo meter
                const comboPercentage = Math.min(100, ((COMBO_TIME_WINDOW - (Date.now() - gameState.lastFoodTime)) / COMBO_TIME_WINDOW) * 100);
                document.getElementById('combo-fill').style.width = comboPercentage + '%';
                
                // Update combo text
                if (gameState.combo >= 2) {
                    document.getElementById('combo-text').textContent = 'COMBO ' + gameState.combo.toFixed(1) + 'x';
                } else {
                    document.getElementById('combo-text').textContent = 'NO COMBO';
                }
            }
        }

        function updateComboOnFoodCollection() {
            gameState.lastFoodTime = Date.now();
            
            // Increase combo
            gameState.combo += 0.2;
            document.getElementById('combo').textContent = gameState.combo.toFixed(1) + 'x';
            
            // Update combo meter
            document.getElementById('combo-fill').style.width = '100%';
            document.getElementById('combo-text').textContent = 'COMBO ' + gameState.combo.toFixed(1) + 'x';
        }

        function updatePowerUps(deltaTime) {
            // Update active power-up timers
            for (const type in gameState.powerUps) {
                if (gameState.powerUps[type].active) {
                    gameState.powerUps[type].timer -= deltaTime;
                    
                    if (gameState.powerUps[type].timer <= 0) {
                        gameState.powerUps[type].active = false;
                        
                        // Special case for freeze power-up
                        if (type === 'freeze') {
                            gameState.frozenObstacles = false;
                        }
                        
                        updatePowerUpIndicator();
                    }
                }
            }
        }

        function updateSpecialPowerUp(deltaTime) {
            if (gameState.specialPowerUp.active) {
                gameState.specialPowerUp.timer -= deltaTime;
                
                // Update timer bar
                const timerBar = document.querySelector('.timer-bar');
                if (timerBar) {
                    const percentage = (gameState.specialPowerUp.timer / SPECIAL_POWER_UP_DURATION) * 100;
                    timerBar.style.width = `${percentage}%`;
                }
                
                if (gameState.specialPowerUp.timer <= 0) {
                    gameState.specialPowerUp.active = false;
                    // Remove timer bar
                    const timerContainer = document.querySelector('.special-powerup-timer');
                    if (timerContainer) {
                        timerContainer.remove();
                    }
                }
            }
        }

        function spawnRandomPowerUp() {
            const availablePowerUps = powerUps.filter(p => !p.active);
            if (availablePowerUps.length > 0) {
                const randomIndex = Math.floor(Math.random() * availablePowerUps.length);
                availablePowerUps[randomIndex].spawn(snake.body, food.position, obstacles);
            }
        }

        function spawnSpecialPowerUp() {
            const specialTypes = ['shrink', 'magnet', 'scoreMultiplier', 'invincible', 'ghost', 'bomb', 'portal', 'freeze', 'double'];
            const randomType = specialTypes[Math.floor(Math.random() * specialTypes.length)];
            
            let newPosition;
            let positionIsValid = false;
            
            // Find a valid position for the special power-up
            while (!positionIsValid) {
                newPosition = {
                    x: Math.floor(Math.random() * (canvas.width / GRID_SIZE)),
                    y: Math.floor(Math.random() * (canvas.height / GRID_SIZE))
                };
                
                positionIsValid = true;
                
                // Check snake collision
                for (const segment of snake.body) {
                    if (segment.x === newPosition.x && segment.y === newPosition.y) {
                        positionIsValid = false;
                        break;
                    }
                }
                
                // Check food collision
                if (food.position.x === newPosition.x && food.position.y === newPosition.y) {
                    positionIsValid = false;
                }
                
                // Check obstacle collision
                for (const obstacle of obstacles) {
                    if (obstacle.x === newPosition.x && obstacle.y === newPosition.y) {
                        positionIsValid = false;
                        break;
                    }
                }
                
                // Check regular power-up collision
                for (const powerUp of powerUps) {
                    if (powerUp.active && powerUp.position.x === newPosition.x && powerUp.position.y === newPosition.y) {
                        positionIsValid = false;
                        break;
                    }
                }
            }
            
            gameState.specialPowerUp = {
                active: true,
                type: randomType,
                timer: SPECIAL_POWER_UP_DURATION,
                position: newPosition
            };
            
            // Add timer bar to UI
            const timerContainer = document.createElement('div');
            timerContainer.className = 'special-powerup-timer';
            const timerBar = document.createElement('div');
            timerBar.className = 'timer-bar';
            timerContainer.appendChild(timerBar);
            document.querySelector('.game-header').appendChild(timerContainer);
        }

        function collectSpecialPowerUp() {
            const type = gameState.specialPowerUp.type;
            
            // Apply special power-up effect
            switch (type) {
                case 'shrink':
                    gameState.powerUps.shrink.active = true;
                    gameState.powerUps.shrink.timer = POWER_UP_DURATION * 2;
                    snake.shrink();
                    break;
                case 'magnet':
                    gameState.powerUps.magnet.active = true;
                    gameState.powerUps.magnet.timer = POWER_UP_DURATION * 2;
                    break;
                case 'scoreMultiplier':
                    gameState.powerUps.scoreMultiplier.active = true;
                    gameState.powerUps.scoreMultiplier.timer = POWER_UP_DURATION * 2;
                    break;
                case 'invincible':
                    gameState.powerUps.invincible.active = true;
                    gameState.powerUps.invincible.timer = POWER_UP_DURATION * 2;
                    break;
                case 'ghost':
                    gameState.powerUps.ghost.active = true;
                    gameState.powerUps.ghost.timer = POWER_UP_DURATION * 2;
                    break;
                case 'bomb':
                    gameState.powerUps.bomb.active = true;
                    gameState.powerUps.bomb.timer = POWER_UP_DURATION * 2;
                    activateBomb();
                    break;
                case 'portal':
                    gameState.powerUps.portal.active = true;
                    gameState.powerUps.portal.timer = POWER_UP_DURATION * 2;
                    activatePortal();
                    break;
                case 'freeze':
                    gameState.powerUps.freeze.active = true;
                    gameState.powerUps.freeze.timer = POWER_UP_DURATION * 2;
                    activateFreeze();
                    break;
                case 'double':
                    gameState.powerUps.double.active = true;
                    gameState.powerUps.double.timer = POWER_UP_DURATION * 2;
                    break;
            }
            
            // Remove special power-up
            gameState.specialPowerUp.active = false;
            
            // Remove timer bar
            const timerContainer = document.querySelector('.special-powerup-timer');
            if (timerContainer) {
                timerContainer.remove();
            }
            
            updatePowerUpIndicator();
        }

        function activateBomb() {
            const head = snake.body[0];
            
            // Remove obstacles within 2 tiles of the snake's head
            for (let i = obstacles.length - 1; i >= 0; i--) {
                const obstacle = obstacles[i];
                const dx = Math.abs(head.x - obstacle.x);
                const dy = Math.abs(head.y - obstacle.y);
                
                if (dx <= 2 && dy <= 2) {
                    obstacles.splice(i, 1);
                }
            }
            
            // Add visual explosion effect
            gameState.bombEffect = {
                x: head.x,
                y: head.y,
                radius: 0,
                maxRadius: GRID_SIZE * 2.5,
                active: true
            };
        }

        function activatePortal() {
            // Teleport snake to a random safe location
            let newPosition;
            let positionIsValid = false;
            
            while (!positionIsValid) {
                newPosition = {
                    x: Math.floor(Math.random() * (canvas.width / GRID_SIZE)),
                    y: Math.floor(Math.random() * (canvas.height / GRID_SIZE))
                };
                
                positionIsValid = true;
                
                // Check obstacle collision
                for (const obstacle of obstacles) {
                    if (obstacle.x === newPosition.x && obstacle.y === newPosition.y) {
                        positionIsValid = false;
                        break;
                    }
                }
            }
            
            // Move snake to new position
            const offsetX = newPosition.x - snake.body[0].x;
            const offsetY = newPosition.y - snake.body[0].y;
            
            for (let i = 0; i < snake.body.length; i++) {
                snake.body[i].x += offsetX;
                snake.body[i].y += offsetY;
            }
            
            // Add portal visual effect
            gameState.portalEffect = {
                x: newPosition.x,
                y: newPosition.y,
                radius: 0,
                maxRadius: GRID_SIZE * 2,
                active: true
            };
        }

        function activateFreeze() {
            // Freeze all obstacles
            gameState.frozenObstacles = true;
            
            // Add freeze visual effect
            gameState.freezeEffect = {
                active: true,
                timer: POWER_UP_DURATION * 2
            };
        }

        function loadAchievements() {
            const savedAchievements = localStorage.getItem('snakeAchievements');
            if (savedAchievements) {
                gameState.achievements = JSON.parse(savedAchievements);
                updateAchievementsUI();
            }
        }

        function saveAchievements() {
            localStorage.setItem('snakeAchievements', JSON.stringify(gameState.achievements));
        }

        function checkAchievements() {
            const score = gameState.score;
            const thresholds = [10, 50, 100, 250, 500];
            
            thresholds.forEach(threshold => {
                if (score >= threshold && !gameState.achievements[threshold]) {
                    gameState.achievements[threshold] = true;
                    document.getElementById(`ach-${threshold}`).classList.add('unlocked');
                    saveAchievements();
                }
            });
        }

        function updateAchievementsUI() {
            for (const threshold in gameState.achievements) {
                if (gameState.achievements[threshold]) {
                    document.getElementById(`ach-${threshold}`).classList.add('unlocked');
                }
            }
        }

        function updateLeaderboard() {
            const leaderboardElement = document.getElementById('leaderboard');
            leaderboardElement.innerHTML = '';
            
            // Sort leaderboard by score (descending)
            const sortedLeaderboard = [...gameState.leaderboard].sort((a, b) => b.score - a.score).slice(0, 5);
            
            // Fill leaderboard
            for (let i = 0; i < 5; i++) {
                const li = document.createElement('li');
                if (i < sortedLeaderboard.length) {
                    li.textContent = `${i+1}. ${sortedLeaderboard[i].name}: ${sortedLeaderboard[i].score}`;
                } else {
                    li.textContent = `${i+1}. ---`;
                }
                leaderboardElement.appendChild(li);
            }
        }

        function updateLeaderboardWithCurrentScore() {
            if (gameState.score > 0) {
                // In a real game, you would prompt for player name
                const playerName = `Player${Math.floor(Math.random() * 1000)}`;
                
                gameState.leaderboard.push({
                    name: playerName,
                    score: gameState.score,
                    date: new Date().toISOString()
                });
                
                // Save to localStorage
                localStorage.setItem('snakeLeaderboard', JSON.stringify(gameState.leaderboard));
                
                // Update UI
                updateLeaderboard();
            }
        }

        function updatePowerUpIndicator() {
            const indicator = document.getElementById('power-up-indicator');
            indicator.innerHTML = '';
            
            for (const type in gameState.powerUps) {
                if (gameState.powerUps[type].active) {
                    const powerUpElement = document.createElement('div');
                    powerUpElement.className = `power-up power-up-${type}`;
                    
                    let displayName = '';
                    switch (type) {
                        case 'speedBoost': displayName = 'SPEED'; break;
                        case 'slowMotion': displayName = 'SLOW'; break;
                        case 'invincible': displayName = 'INVINCIBLE'; break;
                        case 'scoreMultiplier': displayName = '2x SCORE'; break;
                        case 'shrink': displayName = 'SHRINK'; break;
                        case 'magnet': displayName = 'MAGNET'; break;
                        case 'ghost': displayName = 'GHOST'; break;
                        case 'bomb': displayName = 'BOMB'; break;
                        case 'portal': displayName = 'PORTAL'; break;
                        case 'freeze': displayName = 'FREEZE'; break;
                        case 'double': displayName = 'DOUBLE'; break;
                    }
                    
                    powerUpElement.textContent = displayName;
                    indicator.appendChild(powerUpElement);
                }
            }
        }

        function levelUp() {
            gameState.level++;
            document.getElementById('level').textContent = gameState.level;
            
            // Increase speed
            if (gameState.speedMultiplier < MAX_SPEED_MULTIPLIER) {
                gameState.speedMultiplier += SPEED_INCREMENT;
            }
            
            // Add more obstacles
            generateObstacles();
        }

        function loseLife() {
            gameState.lives--;
            document.getElementById('lives').textContent = gameState.lives;
            
            if (gameState.lives <= 0) {
                endGame();
            } else {
                // Reset snake position but keep score and level
                snake.reset();
                food.respawn(snake.body, obstacles);
                
                // Clear active power-ups
                for (const type in gameState.powerUps) {
                    gameState.powerUps[type].active = false;
                }
                updatePowerUpIndicator();
                
                // Clear special power-up
                gameState.specialPowerUp.active = false;
                const timerContainer = document.querySelector('.special-powerup-timer');
                if (timerContainer) {
                    timerContainer.remove();
                }
                
                // Reset combo
                gameState.combo = 1;
                document.getElementById('combo').textContent = '1x';
                document.getElementById('combo-fill').style.width = '0%';
                document.getElementById('combo-text').textContent = 'NO COMBO';
                
                // Unfreeze obstacles if frozen
                gameState.frozenObstacles = false;
            }
        }

        function endGame() {
            gameState.isRunning = false;
            gameState.gameOver = true;
            
            // Update high score if needed
            if (gameState.score > gameState.highScore) {
                gameState.highScore = gameState.score;
                localStorage.setItem('snakeHighScore', gameState.highScore);
                document.getElementById('high-score').textContent = gameState.highScore;
            }
            
            // Update leaderboard
            updateLeaderboardWithCurrentScore();
            
            document.getElementById('final-score').textContent = gameState.score;
            document.getElementById('final-high-score').textContent = gameState.highScore;
            document.getElementById('game-over').style.display = 'flex';
        }

        function draw() {
            // Clear canvas
            ctx.fillStyle = gameState.theme === 'dark' ? '#0a2a0a' : '#c4f03a';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            
            // Draw grid (subtle)
            ctx.strokeStyle = gameState.theme === 'dark' ? '#1e5e1e' : '#8bac0f';
            ctx.lineWidth = 0.5;
            
            for (let x = 0; x < canvas.width; x += GRID_SIZE) {
                ctx.beginPath();
                ctx.moveTo(x, 0);
                ctx.lineTo(x, canvas.height);
                ctx.stroke();
            }
            
            for (let y = 0; y < canvas.height; y += GRID_SIZE) {
                ctx.beginPath();
                ctx.moveTo(0, y);
                ctx.lineTo(canvas.width, y);
                ctx.stroke();
            }
            
            // Draw obstacles
            for (const obstacle of obstacles) {
                if (gameState.frozenObstacles) {
                    ctx.fillStyle = '#45aaf2'; // Blue for frozen obstacles
                } else if (obstacle.type === 'moving') {
                    ctx.fillStyle = '#a55eea'; // Purple for moving obstacles
                } else {
                    ctx.fillStyle = '#8b4513'; // Brown for static obstacles
                }
                
                ctx.fillRect(
                    obstacle.x * GRID_SIZE, 
                    obstacle.y * GRID_SIZE, 
                    GRID_SIZE, 
                    GRID_SIZE
                );
                
                // Obstacle border
                ctx.strokeStyle = '#5d4037';
                ctx.lineWidth = 1;
                ctx.strokeRect(
                    obstacle.x * GRID_SIZE, 
                    obstacle.y * GRID_SIZE, 
                    GRID_SIZE, 
                    GRID_SIZE
                );
                
                // Draw movement indicator for moving obstacles
                if (obstacle.type === 'moving' && !gameState.frozenObstacles) {
                    ctx.fillStyle = '#ffffff';
                    ctx.beginPath();
                    ctx.arc(
                        obstacle.x * GRID_SIZE + GRID_SIZE / 2,
                        obstacle.y * GRID_SIZE + GRID_SIZE / 2,
                        2,
                        0,
                        Math.PI * 2
                    );
                    ctx.fill();
                }
            }
            
            // Draw snake
            snake.body.forEach((segment, index) => {
                // Snake head is brighter
                const color = index === 0 ? 
                    (gameState.theme === 'dark' ? '#9bbc0f' : '#306230') : 
                    (gameState.theme === 'dark' ? '#8bac0f' : '#0f380f');
                ctx.fillStyle = color;
                ctx.fillRect(
                    segment.x * GRID_SIZE, 
                    segment.y * GRID_SIZE, 
                    GRID_SIZE, 
                    GRID_SIZE
                );
                
                // Snake border
                ctx.strokeStyle = gameState.theme === 'dark' ? '#306230' : '#8bac0f';
                ctx.lineWidth = 1;
                ctx.strokeRect(
                    segment.x * GRID_SIZE, 
                    segment.y * GRID_SIZE, 
                    GRID_SIZE, 
                    GRID_SIZE
                );
                
                // Draw eyes on head
                if (index === 0) {
                    ctx.fillStyle = '#000000';
                    const eyeSize = GRID_SIZE / 5;
                    
                    // Left eye
                    ctx.beginPath();
                    ctx.arc(
                        segment.x * GRID_SIZE + GRID_SIZE / 3,
                        segment.y * GRID_SIZE + GRID_SIZE / 3,
                        eyeSize,
                        0,
                        Math.PI * 2
                    );
                    ctx.fill();
                    
                    // Right eye
                    ctx.beginPath();
                    ctx.arc(
                        segment.x * GRID_SIZE + GRID_SIZE * 2/3,
                        segment.y * GRID_SIZE + GRID_SIZE / 3,
                        eyeSize,
                        0,
                        Math.PI * 2
                    );
                    ctx.fill();
                }
            });
            
            // Draw food
            ctx.fillStyle = '#ff0000';
            ctx.beginPath();
            const foodX = food.position.x * GRID_SIZE + GRID_SIZE / 2;
            const foodY = food.position.y * GRID_SIZE + GRID_SIZE / 2;
            ctx.arc(foodX, foodY, GRID_SIZE / 2 - 1, 0, Math.PI * 2);
            ctx.fill();
            
            // Draw power-ups
            powerUps.forEach(powerUp => {
                if (powerUp.active && (!powerUp.hasOwnProperty('visible') || powerUp.visible)) {
                    ctx.fillStyle = powerUp.colors[powerUp.type];
                    ctx.beginPath();
                    const powerUpX = powerUp.position.x * GRID_SIZE + GRID_SIZE / 2;
                    const powerUpY = powerUp.position.y * GRID_SIZE + GRID_SIZE / 2;
                    ctx.arc(powerUpX, powerUpY, GRID_SIZE / 2 - 2, 0, Math.PI * 2);
                    ctx.fill();
                    
                    // Add a symbol inside based on power-up type
                    ctx.fillStyle = '#0f380f';
                    ctx.font = '12px Arial';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    
                    let symbol = '';
                    switch (powerUp.type) {
                        case 'speedBoost': symbol = '⚡'; break;
                        case 'slowMotion': symbol = '⏱️'; break;
                        case 'invincible': symbol = '🛡️'; break;
                        case 'scoreMultiplier': symbol = '⭐'; break;
                        case 'shrink': symbol = '📏'; break;
                        case 'magnet': symbol = '🧲'; break;
                        case 'ghost': symbol = '👻'; break;
                        case 'bomb': symbol = '💣'; break;
                        case 'portal': symbol = '🌀'; break;
                        case 'freeze': symbol = '❄️'; break;
                        case 'double': symbol = '✖️'; break;
                    }
                    
                    ctx.fillText(symbol, powerUpX, powerUpY);
                }
            });
            
            // Draw special power-up
            if (gameState.specialPowerUp.active) {
                ctx.fillStyle = powerUps.find(p => p.type === gameState.specialPowerUp.type).colors[gameState.specialPowerUp.type];
                ctx.beginPath();
                const specialX = gameState.specialPowerUp.position.x * GRID_SIZE + GRID_SIZE / 2;
                const specialY = gameState.specialPowerUp.position.y * GRID_SIZE + GRID_SIZE / 2;
                ctx.arc(specialX, specialY, GRID_SIZE / 2 - 1, 0, Math.PI * 2);
                ctx.fill();
                
                // Add a pulsing effect for special power-ups
                const pulse = (Math.sin(Date.now() / 200) + 1) / 2;
                ctx.strokeStyle = powerUps.find(p => p.type === gameState.specialPowerUp.type).colors[gameState.specialPowerUp.type];
                ctx.lineWidth = 2 + pulse * 2;
                ctx.beginPath();
                ctx.arc(specialX, specialY, GRID_SIZE / 2 + 2, 0, Math.PI * 2);
                ctx.stroke();
                
                // Add symbol
                ctx.fillStyle = '#0f380f';
                ctx.font = '12px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                
                let symbol = '';
                switch (gameState.specialPowerUp.type) {
                    case 'shrink': symbol = '📏'; break;
                    case 'magnet': symbol = '🧲'; break;
                    case 'scoreMultiplier': symbol = '⭐'; break;
                    case 'invincible': symbol = '🛡️'; break;
                    case 'ghost': symbol = '👻'; break;
                    case 'bomb': symbol = '💣'; break;
                    case 'portal': symbol = '🌀'; break;
                    case 'freeze': symbol = '❄️'; break;
                    case 'double': symbol = '✖️'; break;
                }
                
                ctx.fillText(symbol, specialX, specialY);
            }
            
            // Draw bomb effect
            if (gameState.bombEffect && gameState.bombEffect.active) {
                const bomb = gameState.bombEffect;
                bomb.radius += 2;
                
                ctx.strokeStyle = '#e17055';
                ctx.lineWidth = 3;
                ctx.beginPath();
                ctx.arc(
                    bomb.x * GRID_SIZE + GRID_SIZE / 2,
                    bomb.y * GRID_SIZE + GRID_SIZE / 2,
                    bomb.radius,
                    0,
                    Math.PI * 2
                );
                ctx.stroke();
                
                if (bomb.radius >= bomb.maxRadius) {
                    gameState.bombEffect.active = false;
                }
            }
            
            // Draw portal effect
            if (gameState.portalEffect && gameState.portalEffect.active) {
                const portal = gameState.portalEffect;
                portal.radius += 1;
                
                ctx.strokeStyle = '#a55eea';
                ctx.lineWidth = 2;
                ctx.setLineDash([5, 5]);
                ctx.beginPath();
                ctx.arc(
                    portal.x * GRID_SIZE + GRID_SIZE / 2,
                    portal.y * GRID_SIZE + GRID_SIZE / 2,
                    portal.radius,
                    0,
                    Math.PI * 2
                );
                ctx.stroke();
                ctx.setLineDash([]);
                
                if (portal.radius >= portal.maxRadius) {
                    gameState.portalEffect.active = false;
                }
            }
            
            // Draw freeze effect
            if (gameState.freezeEffect && gameState.freezeEffect.active) {
                ctx.strokeStyle = '#45aaf2';
                ctx.lineWidth = 3;
                ctx.setLineDash([5, 5]);
                ctx.strokeRect(0, 0, canvas.width, canvas.height);
                ctx.setLineDash([]);
            }
            
            // Draw invincibility effect if active
            if (gameState.powerUps.invincible.active) {
                ctx.strokeStyle = '#ffe66d';
                ctx.lineWidth = 3;
                ctx.setLineDash([5, 5]);
                ctx.strokeRect(0, 0, canvas.width, canvas.height);
                ctx.setLineDash([]);
            }
            
            // Draw magnet effect if active
            if (gameState.powerUps.magnet.active) {
                const head = snake.body[0];
                ctx.strokeStyle = '#fd79a8';
                ctx.lineWidth = 1;
                ctx.setLineDash([3, 3]);
                ctx.beginPath();
                ctx.arc(
                    head.x * GRID_SIZE + GRID_SIZE / 2,
                    head.y * GRID_SIZE + GRID_SIZE / 2,
                    GRID_SIZE * 3,
                    0,
                    Math.PI * 2
                );
                ctx.stroke();
                ctx.setLineDash([]);
            }
            
            // Draw ghost effect if active
            if (gameState.powerUps.ghost.active) {
                const head = snake.body[0];
                ctx.strokeStyle = '#81ecec';
                ctx.lineWidth = 2;
                ctx.setLineDash([5, 5]);
                ctx.beginPath();
                ctx.arc(
                    head.x * GRID_SIZE + GRID_SIZE / 2,
                    head.y * GRID_SIZE + GRID_SIZE / 2,
                    GRID_SIZE * 1.5,
                    0,
                    Math.PI * 2
                );
                ctx.stroke();
                ctx.setLineDash([]);
            }
        }

        function drawMiniMap() {
            // Clear mini map
            miniMapCtx.fillStyle = gameState.theme === 'dark' ? '#0a2a0a' : '#c4f03a';
            miniMapCtx.fillRect(0, 0, miniMapCanvas.width, miniMapCanvas.height);
            
            const scaleX = miniMapCanvas.width / canvas.width;
            const scaleY = miniMapCanvas.height / canvas.height;
            const cellSize = GRID_SIZE * Math.min(scaleX, scaleY);
            
            // Draw obstacles on mini map
            miniMapCtx.fillStyle = '#8b4513';
            for (const obstacle of obstacles) {
                miniMapCtx.fillRect(
                    obstacle.x * GRID_SIZE * scaleX,
                    obstacle.y * GRID_SIZE * scaleY,
                    cellSize,
                    cellSize
                );
            }
            
            // Draw food on mini map
            miniMapCtx.fillStyle = '#ff0000';
            miniMapCtx.beginPath();
            miniMapCtx.arc(
                food.position.x * GRID_SIZE * scaleX + cellSize / 2,
                food.position.y * GRID_SIZE * scaleY + cellSize / 2,
                cellSize / 2,
                0,
                Math.PI * 2
            );
            miniMapCtx.fill();
            
            // Draw snake on mini map
            snake.body.forEach((segment, index) => {
                if (index === 0) {
                    miniMapCtx.fillStyle = '#9bbc0f'; // Head color
                } else {
                    miniMapCtx.fillStyle = '#8bac0f'; // Body color
                }
                
                miniMapCtx.fillRect(
                    segment.x * GRID_SIZE * scaleX,
                    segment.y * GRID_SIZE * scaleY,
                    cellSize,
                    cellSize
                );
            });
            
            // Draw power-ups on mini map
            powerUps.forEach(powerUp => {
                if (powerUp.active) {
                    miniMapCtx.fillStyle = powerUp.colors[powerUp.type];
                    miniMapCtx.beginPath();
                    miniMapCtx.arc(
                        powerUp.position.x * GRID_SIZE * scaleX + cellSize / 2,
                        powerUp.position.y * GRID_SIZE * scaleY + cellSize / 2,
                        cellSize / 2,
                        0,
                        Math.PI * 2
                    );
                    miniMapCtx.fill();
                }
            });
            
            // Draw special power-up on mini map
            if (gameState.specialPowerUp.active) {
                miniMapCtx.fillStyle = powerUps.find(p => p.type === gameState.specialPowerUp.type).colors[gameState.specialPowerUp.type];
                miniMapCtx.beginPath();
                miniMapCtx.arc(
                    gameState.specialPowerUp.position.x * GRID_SIZE * scaleX + cellSize / 2,
                    gameState.specialPowerUp.position.y * GRID_SIZE * scaleY + cellSize / 2,
                    cellSize / 2,
                    0,
                    Math.PI * 2
                );
                miniMapCtx.fill();
                
                // Add a pulsing effect for special power-ups on mini map
                const pulse = (Math.sin(Date.now() / 200) + 1) / 2;
                miniMapCtx.strokeStyle = powerUps.find(p => p.type === gameState.specialPowerUp.type).colors[gameState.specialPowerUp.type];
                miniMapCtx.lineWidth = 1 + pulse;
                miniMapCtx.beginPath();
                miniMapCtx.arc(
                    gameState.specialPowerUp.position.x * GRID_SIZE * scaleX + cellSize / 2,
                    gameState.specialPowerUp.position.y * GRID_SIZE * scaleY + cellSize / 2,
                    cellSize / 2 + 2,
                    0,
                    Math.PI * 2
                );
                miniMapCtx.stroke();
            }
        }

        // Initialize the game when the page loads
        window.addEventListener('load', init);
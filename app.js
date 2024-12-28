const express = require('express');
const path = require('path');
const mongoose = require('mongoose');
const socketIO = require('socket.io');
const http = require('http');
const session = require('express-session');
const User = require('./models/User'); // Import the User model

const app = express();
app.use(express.json()); // Middleware to parse JSON bodies

const sessionMiddleware = session({
    secret: 'MySecretKey',  // حتماً مقدار قوی‌تری بگذارید
    resave: false,
    saveUninitialized: false,
    cookie: {
        secure: false, // اگر SSL ندارید، false بگذارید
        // maxAge: 1000 * 60 * 60 // عمر کوکی (اختیاری)
    }
});
app.use(sessionMiddleware);

// Connect to MongoDB`
const mongoURI = 'mongodb://localhost:27017/uno';
mongoose.connect(mongoURI)
    .then(() => console.log('MongoDB connected...'))
    .catch(err => console.log(err));

const server = http.createServer(app);
const io = socketIO(server);

const PORT = 3000;
server.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});

// Serve static files from the 'graphic' directory
app.use(express.static(path.join(__dirname, 'graphic')));

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'graphic/login.html'));
});

app.get('/signup', (req, res) => {
    res.sendFile(path.join(__dirname, 'graphic/signup.html'));
});

app.get('/list', (req, res) => {
    if (!req.session.user) {
        return res.redirect('/');
    }
    // در غیر این صورت فایل list.html را بفرست
    res.sendFile(path.join(__dirname, 'graphic/list.html'));
});


app.get('/game/:gameId', (req, res) => {
    res.sendFile(path.join(__dirname, 'graphic/game.html'));
});

app.post('/login', async (req, res) => {
    const { username, password } = req.body;
    try {
        const user = await User.findOne({ username, password });
        if (user) {
            // درج اطلاعات کاربر در Session، اگر Session هم استفاده می‌کنید
            req.session.user = {
                username: user.username,
            };
            res.status(200).send('Login successful');
        } else {
            res.status(400).send('Invalid credentials');
        }
    } catch (err) {
        console.error(err);
        res.status(500).send('Server error');
    }
});

// Handle user signup
app.post('/signup', async (req, res) => {
    const { username, password } = req.body;
    try {

        const user = new User({ username, password });
        await user.save();
        res.status(201).send('User created successfully');
    } catch (err) {
        console.error(err);
        res.status(400).send('Error creating user');
    }
});

let onlineUsers = {};
let games = [];
let onlinegames = [];


// این تابع SessionMiddleware را به Socket.io تزریق می‌کند
io.use((socket, next) => {
    sessionMiddleware(socket.request, {}, next);
});


io.on('connection', (socket) => {

    const session = socket.request.session;
    const user = session.user;
    if (!user) {
        // یعنی کسی که سشن لاگین ندارد
        console.log('A socket connected but user not logged in.');
        return;
    }

    console.log('A socket connected. User is:', user.username);




    

    socket.on('disconnect', () => {
        console.log('User disconnected:', socket.id);

        let gameToRemove = null;
        let isCreator = false;

        // از Session بخوانید؛ ممکن است null باشد، ولی غالباً هنوز وجود دارد
        const user = socket.request.session?.user;

        for (const game of games) {
            // ببینیم آیا این سوکت در لیست بازیکنان وجود دارد
            const index = game.players.indexOf(socket.id);
            if (index !== -1) {
                console.log(`Player ${socket.id} is leaving game ${game.id}.`);

                // اگر creator بازی با نام کاربری در سشن برابر باشد، یعنی سازنده است
                if (game.creator === user?.username) {
                    isCreator = true;
                }

                // بازیکن را از لیست players حذف می‌کنیم
                game.players.splice(index, 1);
                game.currentPlayers--;

                // اگر سازنده باشد، باید بازی را حذف کنیم
                if (isCreator) {
                    gameToRemove = game.id;
                }
            }
        }

        // حذف کامل بازی اگر سازنده بود
        if (gameToRemove) {
            console.log(`Removing game ${gameToRemove} because the creator disconnected.`);

            // پیدا کردن بازی
            const game = games.find(g => g.id === gameToRemove);
            // به همهٔ بازیکنان باقی‌ماندهٔ این بازی اطلاع بده
            if (game) {
                for (const playerId of game.players) {
                    const playerSocket = io.sockets.sockets.get(playerId);
                    if (playerSocket) {
                        playerSocket.emit('game removed', {
                            message: 'The game has been disbanded because the creator left.',
                            gameId: gameToRemove
                        });
                    }
                }
            }
            // حذف از آرایهٔ games
            games = games.filter(g => g.id !== gameToRemove);
            console.log(`Game ${gameToRemove} has been removed.`);
        }


        io.emit('update game list', games);
    });


    // Handle game creation
    socket.on('create game', ({ playersCount }) => {
        console.log(`${socket.id}:is the socket`);
        const user = socket.request.session.user;
        if (!user) {
            // یعنی سشن خالی یا کاربر لاگین نکرده
            console.log('User not logged in, cannot create game.');
            return;
        }


        const game = {
            id: socket.id,//?? socket id creator
            name: `Game-${games.length + 1}`,
            creator: user.username,
            currentPlayers: 1,
            maxPlayers: playersCount,
            players: [socket.id],
            pendingRequests: [],
            status: 'waiting'
        };
        games.push(game);

        // Log the current state of the games array
        // console.log('Current games:', games);

        io.emit('update game list', games);
    });



    // Handle join game requests
    socket.on('join game request', ({ gameId }) => {
        const game = games.find(g => g.id === gameId);
        if (!game) {
            console.log('Game not found');
            return;
        }

        // استخراج نام کاربری از Session
        const sessionUser = socket.request.session?.user;
        if (!sessionUser) {
            console.log('User not logged in, cannot join.');
            return;
        }

        // پیدا کردن سوکتی که سازنده در آن قرار دارد. فرض گرفته‌ایم
        // که سازنده همان first player یعنی game.players[0] است:
        const creatorSocketId = game.players[0];
        const creatorSocket = io.sockets.sockets.get(creatorSocketId);

        if (!creatorSocket) {
            console.log('Creator socket not found. Possibly disconnected.');
            return;
        }

        // برای دسترسی به نام کاربری درخواست‌دهنده، از sessionUser.username استفاده می‌کنیم
        creatorSocket.emit('join request', {
            gameId,
            requesterId: socket.id,            // ID سوکت درخواست‌دهنده
            username: sessionUser.username     // نام کاربری درخواست‌دهنده از Session
        });
    });


    // Handle join request responses
    socket.on('join request response', ({ gameId, requesterId, accept }) => {
        const game = games.find(g => g.id === gameId);
        if (game && accept) {
            game.players.push(requesterId);
            game.currentPlayers++;
            if (game.currentPlayers === game.maxPlayers) {
                game.status = 'Full';
                game.players.forEach(playerId => {
                    const playerSocket = io.sockets.sockets.get(playerId);
                    playerSocket.emit('start game', { gameId });
                });
                // game.players = []; // Reset the players array
                console.log(`Game ${gameId} has started. Players list has been cleared.`);
                console.log('Current games:', games);

            }
            io.to(requesterId).emit('join request response', { message: 'You have been added to the game!' });
            io.emit('update game list', games);
        } else if (game) {
            io.to(requesterId).emit('join request response', { message: 'Your join request was declined.' });
        }
    });



    // A function to create a full UNO deck of 108 cards
    function createUnoDeck() {
        const colors = ['red', 'green', 'blue', 'yellow'];
        const deck = [];

        // Add number cards
        for (const color of colors) {
            deck.push({ color, value: 0, type: 'number' });
            for (let i = 1; i <= 9; i++) {
                deck.push({ color, value: i, type: 'number' });
                deck.push({ color, value: i, type: 'number' });
            }
            // Action cards: skip, reverse, draw2 (2 each)
            for (let j = 0; j < 2; j++) {
                deck.push({ color, type: 'skip' });
                deck.push({ color, type: 'reverse' });
                deck.push({ color, type: 'draw2' });
            }
        }

        // Wild cards (4 wild, 4 wildDraw4)
        for (let i = 0; i < 4; i++) {
            deck.push({ type: 'wild' });
            deck.push({ type: 'wildDraw4' });
        }

        return deck;
    }

    // A simple shuffle function
    function shuffle(array) {
        for (let i = array.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [array[i], array[j]] = [array[j], array[i]];
        }
        return array;
    }

    // Function to draw initial upcard that must be a number card
    function drawInitialUpCard(deck) {
        let index = deck.findIndex(card => card.type === 'number');
        if (index === -1) {
            // If no number card found, which is highly unlikely, just take top card
            index = 0;
        }
        const upcard = deck.splice(index, 1)[0];
        return upcard;
    }

    // Function to deal cards to a user
    function dealCards(deck, count) {
        const dealt = [];
        for (let i = 0; i < count; i++) {
            dealt.push(deck.pop());
        }
        return dealt;
    }

    // Now we modify the socket event
    socket.on('creat playboard', ({ idgame }) => {
        console.log(`${socket.id} connected with game ID: ${idgame}`);

        // Check if the game already exists
        let game = onlinegames.find(g => g.id === idgame);

        if (!game) {
            // Create a new game since it doesn't exist yet
            let deck = createUnoDeck();
            shuffle(deck);

            const upcard = drawInitialUpCard(deck);

            const onlinegame = {
                id: idgame,
                name: `OnlineGame-${onlinegames.length + 1}`,
                cardbank: deck,    // now has 107 cards left
                upcard: upcard,
                direction: 0,
                currentTurnNumber: 1,
                users: []          // no users yet
                // You might also store currentPlayerIndex or turn order here if needed.
            };

            onlinegames.push(onlinegame);
            game = onlinegame;
            console.log('New online game created:', onlinegames);
            // socket.emit('player hand');
        }

        // At this point, the game exists. We add the new player to it:
        // The new player gets 7 random cards
        const userCards = dealCards(game.cardbank, 1);//**************** */

        // The turn number is simply the length of the users array + 1 (first user = 1, second = 2, etc.)
        const turnNumber = game.users.length + 1;

        const sessionUser = socket.request.session.user;

        game.users.push({
            socketId: socket.id,
            username: sessionUser.username, // اینجا نام کاربری را می‌گذاریم
            userCards: userCards,
            turnNumber: turnNumber
        });

        console.log(JSON.stringify(onlinegames, null, 2));
        socket.emit('initial hand', { hand: userCards, upcard: game.upcard, turnNumber: turnNumber, currentTurnNumber: game.currentTurnNumber });


    });

    socket.on('play card', async ({ gameId, cardIndex, chosenColor }) => {
        console.log('play card first');
        const game = onlinegames.find(g => g.id === gameId);
        if (!game) {
            socket.emit('invalid move', { message: 'Game not found.' });
            return;
        }

        // Find the current player in the game
        const currentPlayer = game.users.find(u => u.socketId === socket.id);
        if (!currentPlayer) {
            socket.emit('invalid move', { message: 'You are not a player in this game.' });
            return;
        }

        // Check if it's this player's turn
        if (currentPlayer.turnNumber !== game.currentTurnNumber) {
            socket.emit('invalid move', { message: 'It is not your turn.' });
            return;
        }

        // Validate card index
        if (cardIndex < 0 || cardIndex >= currentPlayer.userCards.length) {
            socket.emit('invalid move', { message: 'Invalid card selection.' });
            return;
        }

        const cardToPlay = currentPlayer.userCards[cardIndex];

        // Validate that the card can be played
        if (!canPlayCard(cardToPlay, game.upcard, game)) {
            socket.emit('invalid move', { message: 'You cannot play this card.' });
            return;
        }

        // If it's a wild card, apply chosen color
        if ((cardToPlay.type === 'wild' || cardToPlay.type === 'wildDraw4') && chosenColor) {
            cardToPlay.color = chosenColor;
        }

        // Remove the card from player's hand
        currentPlayer.userCards.splice(cardIndex, 1);

        // Place it on the discard pile (or update the upcard)
        game.upcard = cardToPlay;

        if (cardToPlay.type === 'skip' || cardToPlay.type === 'reverse' || cardToPlay.type === 'draw2' || cardToPlay.type === 'wildDraw4') {
            // Apply any action cards effects
            applyCardEffect(cardToPlay, game);
        }
        console.log('current usercard length:' + currentPlayer.userCards.length);


        // currentPlayer = یکی از اعضای game.users که socketId === socket.id
        if (currentPlayer.userCards.length === 0) {
            console.log(`Player ${currentPlayer.username} has no cards left. Game over!`);
            
            // بروزرسانی آمار در دیتابیس
            try {
                // اضافه کردن برد برای برنده
                await User.findOneAndUpdate(
                    { username: currentPlayer.username },
                    { $inc: { wins: 1 } }
                );
            } catch (error) {
                console.error('Error updating winner stats:', error);
            }

            // اضافه کردن باخت برای بقیه
            for (const u of game.users) {
                if (u.username !== currentPlayer.username) {
                    try {
                        await User.findOneAndUpdate(
                            { username: u.username },
                            { $inc: { losses: 1 } }
                        );
                    } catch (error) {
                        console.error('Error updating loser stats:', error);
                    }
                }
            }

            game.users.forEach(u => {
                io.to(u.socketId).emit('game over', {
                  winnerUsername: currentPlayer.username,
                  winnerSocketId: currentPlayer.socketId,
                });
              });
              

            // ...
            return;
        }



        // Move to the next player's turn
        nextPlayerTurn(game);

        // Emit the updated state to all players
        emitGameState(game);
    });


    // Example helper functions (you must define these according to your game's logic):

    function canPlayCard(card, upcard, game) {
        // Add the current upcard to the cardbank (to simulate it going into the draw pile after play)
        game.cardbank.push(upcard);

        // Wild and Wild Draw 4 are always playable
        if (card.type === 'wild' || card.type === 'wildDraw4') return true;

        // If both the played card and the upcard are action cards with the same type (e.g., Reverse, Skip, Draw2)
        const actionCards = ['reverse', 'skip', 'draw2'];
        if (actionCards.includes(card.type) && card.type === upcard.type) return true;

        // If both are number cards, check for matching color or value
        if (card.type === 'number' && upcard.type === 'number') {
            return card.color === upcard.color || card.value === upcard.value;
        }

        // For action cards, they can also be played if their color matches the upcard's color
        return card.color === upcard.color;
    }


    function applyCardEffect(card, game) {
        if (card.type === 'skip') {
            const totalPlayers = game.users.length;
            // game.currentTurnNumber = ((game.currentTurnNumber - 1 + 2) % totalPlayers) + 1;
            if (game.direction === 0) {
                game.currentTurnNumber = (game.currentTurnNumber % totalPlayers) + 1;
            } else {
                game.currentTurnNumber = ((game.currentTurnNumber - 2 + totalPlayers) % totalPlayers) + 1;
            }
        } else if (card.type === 'reverse') {
            const totalPlayers = game.users.length;

            if (totalPlayers == 2) {
                game.currentTurnNumber = (game.currentTurnNumber % totalPlayers) + 1;
            }
            else if (game.direction === 0)
                game.direction = 1;
            else
                game.direction = 0;
        } else if (card.type === 'draw2') {

            const totalPlayers = game.users.length;
            let nextPlayerTurn


            if (game.direction === 0) {
                nextPlayerTurn = (game.currentTurnNumber % totalPlayers) + 1;
            } else {
                nextPlayerTurn = ((game.currentTurnNumber - 2 + totalPlayers) % totalPlayers) + 1;
            }

            // Find the next player
            let nextPlayer = game.users.find(u => u.turnNumber === nextPlayerTurn);

            // Draw 2 cards for the next player
            let drawnCards = game.cardbank.splice(0, 2);
            nextPlayer.userCards.push(...drawnCards);

            // After the next player draws 2 cards, they lose their turn (skip them)
            game.currentTurnNumber = nextPlayerTurn;
        } else if (card.type === 'wildDraw4') {
            const totalPlayers = game.users.length;
            let nextPlayerTurn;


            if (game.direction === 0) {
                nextPlayerTurn = (game.currentTurnNumber % totalPlayers) + 1;
            } else {
                nextPlayerTurn = ((game.currentTurnNumber - 2 + totalPlayers) % totalPlayers) + 1;
            }

            // Find the next player
            let nextPlayer = game.users.find(u => u.turnNumber === nextPlayerTurn);

            // Draw 2 cards for the next player
            let drawnCards = game.cardbank.splice(0, 4);
            nextPlayer.userCards.push(...drawnCards);

            // After the next player draws 2 cards, they lose their turn (skip them)
            game.currentTurnNumber = nextPlayerTurn;
        }
    }
    let number;
    function nextPlayerTurn(game) {
        const totalPlayers = game.users.length;
        number++;





        if (game.direction === 0) {
            game.currentTurnNumber = (game.currentTurnNumber % totalPlayers) + 1;
        } else {
            game.currentTurnNumber = ((game.currentTurnNumber - 2 + totalPlayers) % totalPlayers) + 1;
        }
        console.log('game.cuurentnumber:' + game.currentTurnNumber + 'number turn =>', number);

    }

    socket.on('end turn', ({ gameId }) => {

        const game = onlinegames.find(g => g.id === gameId);
        nextPlayerTurn(game);
        emitGameState(game);
    });


    function emitGameState(game) {
        console.log('emit game state');

        // Send updated state to each player
        // Each player gets their own hand and the upcard
        for (const user of game.users) {
            io.to(user.socketId).emit('update hand', {
                hand: user.userCards,
                upcard: game.upcard,
                currentTurnNumber: game.currentTurnNumber
            });
        }
    }


    socket.on('draw card', ({ gameId }) => {
        const game = onlinegames.find(g => g.id === gameId);

        if (!game) {
            socket.emit('invalid move', { message: 'Game not found.' });
            return;
        }

        // Find the current player in the game
        const currentPlayer = game.users.find(u => u.socketId === socket.id);

        if (!currentPlayer) {
            socket.emit('invalid move', { message: 'You are not a player in this game.' });
            return;
        }

        // Check if it's the player's turn
        if (game.currentTurnNumber !== currentPlayer.turnNumber) {
            socket.emit('invalid move', { message: 'It is not your turn.' });
            return;
        }

        // Check if the cardbank is empty and refill it if needed
        // if (game.cardbank.length === 0) {
        //     if (game.discardPile.length > 1) {
        //         // Refill the cardbank from the discard pile, except the last played card
        //         const lastUpcard = game.discardPile.pop(); // Keep the top card
        //         game.cardbank.push(...game.discardPile);   // Add the rest to the cardbank
        //         game.discardPile = [lastUpcard];           // Reset discard pile with the last upcard
        //         shuffle(game.cardbank);                   // Shuffle the new cardbank
        //     } else {
        //         // No cards left in cardbank and discard pile
        //         socket.emit('game update', { message: 'No cards left to draw!' });
        //         return;
        //     }
        // }

        // Draw a card for the player
        const drawnCard = game.cardbank.shift(); // Remove the top card from the cardbank
        currentPlayer.userCards.push(drawnCard); // Add the card to the player's hand

        // Notify the player of their updated hand
        socket.emit('update hand', {
            hand: currentPlayer.userCards,
            upcard: game.upcard,
            currentTurnNumber: game.currentTurnNumber
        });

        // Optional: Notify all players that the current player drew a card
        // io.to(game.id).emit('player drew card', {
        //     playerId: socket.id,
        //     cardCount: currentPlayer.userCards.length
        // });
    });









});

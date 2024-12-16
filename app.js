const express = require('express');
const path = require('path');
const mongoose = require('mongoose');
const socketIO = require('socket.io');
const http = require('http');
const User = require('./models/User'); // Import the User model


const app = express();
app.use(express.json()); // Middleware to parse JSON bodies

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
    res.sendFile(path.join(__dirname, 'graphic/list.html'));
});

app.get('/game/:gameId', (req, res) => {
    res.sendFile(path.join(__dirname, 'graphic/game.html'));
});


let onlineUsers = {};
let games = [];
let onlinegames = [];


io.on('connection', (socket) => {

    console.log('User connected:', socket.id);

    // Handle user login
    socket.on('user login', (username) => {
        onlineUsers[socket.id] = username;
        io.emit('online users', Object.values(onlineUsers));
        console.log(`${username} has logged in.`);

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

    // Handle user login
    app.post('/login', async (req, res) => {
        const { username, password } = req.body;
        try {
            const user = await User.findOne({ username, password });
            if (user ) {
                res.status(200).send('Login successful');
            } else {
                res.status(400).send('Invalid credentials');
            }
        } catch (err) {
            console.error(err);
            res.status(500).send('Server error');
        }
    });

    socket.on('disconnect', () => {
        console.log('User disconnected:', socket.id);
        // io.emit('online users', Object.values(onlineUsers));
        // games = games.filter(game => !game.players.includes(socket.id));



        let gameToRemove = null;
        let isCreator = false;

        // Iterate through all games
        for (const game of games) {
            // Check if the disconnected user is in the current game's players
            for (let i = 0; i < game.players.length; i++) {
                if (game.players[i] === socket.id) {
                    console.log('online user',onlineUsers);
                    
                    console.log(`${game.creator}==${onlineUsers[socket.id]}`);
                    
                    // Determine if the user is the creator
                    if (game.creator === onlineUsers[socket.id]) {
                        isCreator = true;
                    }

                    // Remove the user from the players list
                    game.players.splice(i, 1);
                    game.currentPlayers--;

                    // If the user is the creator, mark the game for removal
                    if (isCreator ) {
                        console.log('i am creator');
                        
                        gameToRemove = game.id;
                    }
                    break;
                }
            }
        }

        // If the user was the creator, clean up the game
        if (gameToRemove  ) {
            console.log('i am here');

            // Find the game to remove
            const game = games.find(g => g.id === gameToRemove);

            // Notify all players in the game
            if (game ) {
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

            // Remove the game from the list of games
            games = games.filter(game => game.id !== gameToRemove);

            console.log(`Game ${gameToRemove} has been removed because the creator disconnected.`);
        }

        delete onlineUsers[socket.id];
        
        io.emit('update game list', games);

    });


    // Handle game creation
    socket.on('create game', ({ playersCount }) => {
         console.log(`${socket.id}:is the socket`);
         console.log(`${onlineUsers[socket.id]}:is the username`);


        const game = {
            id: socket.id ,//?? socket id creator
            name: `Game-${games.length + 1}`,
            creator: onlineUsers[socket.id],
            currentPlayers: 1,
            maxPlayers: playersCount,
            players: [socket.id],
            pendingRequests: [],
            status:'waiting'
        };
        games.push(game);

        // Log the current state of the games array
        // console.log('Current games:', games);

        io.emit('update game list', games);
    });

   

    // Handle join game requests
    socket.on('join game request', ({ gameId }) => {
        const game = games.find(g => g.id === gameId);
        if (game) {
           // console.log(`i can find game ${game.name}`);
            game.pendingRequests.push(socket.id);
            const creatorSocket = io.sockets.sockets.get(game.players[0]);
            creatorSocket.emit('join request', { gameId, requesterId:socket.id, username:onlineUsers[socket.id]  });
        }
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
                currentTurnNumber:1,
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
        const userCards = dealCards(game.cardbank, 7);
    
        // The turn number is simply the length of the users array + 1 (first user = 1, second = 2, etc.)
        const turnNumber = game.users.length + 1;
    
        // Add the new user to the game's user list
        game.users.push({
        socketId: socket.id,
        userCards: userCards,
        turnNumber: turnNumber
        });
    
        // Now the game has at least one user. The first user to join gets turnNumber=1, meaning they go first.
        //console.log(JSON.stringify(onlinegames, null, 2));

        // If you want to notify the client about their cards, you can do that now:
        socket.emit('initial hand', { hand: userCards, upcard: game.upcard, turnNumber: turnNumber, currentTurnNumber:game.currentTurnNumber });
    
        // If you want, you can also notify all players about the updated state:
        // io.to(idgame).emit('game state update', {
        //   upcard: game.upcard,
        //   users: game.users.map(u => ({ socketId: u.socketId, cardCount: u.userCards.length, turnNumber: u.turnNumber }))
        // });
    });
    









});

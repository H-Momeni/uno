const socket = io();

let userTurnNumber = null;
let currentUpcard = null;
let userHand = [];

// When DOM is loaded, ask the server to create/join the playboard
document.addEventListener('DOMContentLoaded', () => {
    const idgame = localStorage.getItem('idgame');
    console.log(`${idgame} is idgame!!!!`);
    socket.emit('creat playboard', { idgame: idgame });
});

socket.on('initial hand', ({ hand, upcard, turnNumber, currentTurnNumber }) => {
    userHand = hand;
    currentUpcard = upcard;
    userTurnNumber = turnNumber;

    // Update the discard pile with upcard
    const discardPile = document.getElementById('discard-pile');
    discardPile.innerHTML = '';
    const upcardDiv = document.createElement('div');
    upcardDiv.classList.add('card');
    if (upcard.color) {
        upcardDiv.classList.add(upcard.color);
    }
    upcardDiv.textContent = (upcard.type === 'number') ? upcard.value : upcard.type;
    discardPile.appendChild(upcardDiv);

    // Display the player's hand
    renderPlayerHand();

    // Update turn indicator
    // document.getElementById('current-turn-indicator').textContent = `Your turn number is: ${turnNumber}`;

    // Check if it's this player's turn
    if (currentTurnNumber == turnNumber) {
        unfreezePage();
    } else {
        // Check if the page is already frozen
        const overlay = document.getElementById('overlay');
        if (!overlay) {
            // If not frozen, freeze the page
            freezePage();
        }
    }
});

// Render the player's hand
function renderPlayerHand() {
    const playerCardsContainer = document.getElementById('player-cards');
    playerCardsContainer.innerHTML = '';
    userHand.forEach((card, index) => {
        const cardElem = document.createElement('div');
        cardElem.classList.add('card');
        if (card.color) {
            cardElem.classList.add(card.color);
        }
        cardElem.textContent = (card.type === 'number') ? card.value : card.type;

        cardElem.addEventListener('click', () => {
            // Attempt to play this card if it's your turn and page isn't frozen
            if (!document.getElementById('overlay')) {
                attemptPlayCard(index);
            }
        });

        playerCardsContainer.appendChild(cardElem);
    });
}

// Try to play a selected card
function attemptPlayCard(cardIndex) {
    document.getElementById('play-card-btn').style.display = 'none';

    console.log('card index');
    const cardToPlay = userHand[cardIndex];

    // Extract gameId from URL
    const pathParts = window.location.pathname.split('/');
    const gameId = pathParts[pathParts.length - 1];

    // Check if the card is playable - this logic can be rudimentary on the client,
    // but ideally you let the server validate. For demonstration:
    if (isCardPlayable(cardToPlay, currentUpcard)) {
        if (cardToPlay.type === 'wild' || cardToPlay.type === 'wildDraw4') {
            promptWildColor().then(chosenColor => {
                socket.emit('play card', {
                    gameId: gameId,
                    cardIndex: cardIndex,
                    chosenColor: chosenColor
                });
            });
        } else {
            socket.emit('play card', {
                gameId: gameId,
                cardIndex: cardIndex
            });
        }
    } else {
        alert("You cannot play this card. It does not match the upcard.");
    }
}

// Check if a card can be played (basic logic)
function isCardPlayable(card, upcard) {
    // If it's a wild card, always playable
    if (card.type === 'wild' || card.type === 'wildDraw4') {
        return true;
    }

    if (card.color === upcard.color || card.value === upcard.value) {
        // Match number or color
        return true;
    } else if (card.type === 'skip' && upcard.type === 'skip') {
        return true;
    } else if (card.type === 'reverse' && upcard.type === 'reverse') {
        return true;
    } else if (card.type === 'draw2' && upcard.type === 'draw2') {
        return true;
    }

    return false;
}

// Prompt user to choose a color for wild card
function promptWildColor() {
    return new Promise((resolve) => {
        const colors = ['red', 'green', 'blue', 'yellow'];
        const colorChoice = prompt("Choose a color: red, green, blue, yellow");
        if (colors.includes(colorChoice.toLowerCase())) {
            resolve(colorChoice.toLowerCase());
        } else {
            // If invalid choice, default to red or prompt again
            resolve('red');
        }
    });
}

// Define a flag to track if "Draw Card" button was clicked
let drawCardClicked = false;

// Handle "Draw Card" button click
document.getElementById('draw-card-btn').addEventListener('click', () => {
    const pathParts = window.location.pathname.split('/');
    const gameId = pathParts[pathParts.length - 1];
    if (!document.getElementById('overlay')) {
        socket.emit('draw card', { gameId: gameId });

        // Show the Play Card button
        const playCardButton = document.getElementById('play-card-btn');
        playCardButton.style.display = 'block';

        // Disable the Draw Card button
        const drawCardButton = document.getElementById('draw-card-btn');
        drawCardButton.disabled = true;

        // Set the flag to true
        drawCardClicked = true;
    }
});


// Handle "next turn" button (play-card-btn)
document.getElementById('play-card-btn').addEventListener('click', () => {
    console.log('accept play btn');
    const pathParts = window.location.pathname.split('/');
    const gameId = pathParts[pathParts.length - 1];
    if (!document.getElementById('overlay')) {
        // Emit an event to the server to end turn if the player can't play any card
        document.getElementById('play-card-btn').disabled = true;
        socket.emit('end turn', { gameId: gameId });

    }
});

// This event would be sent by the server when the hand updates after drawing or playing a card
socket.on('update hand', ({ hand, upcard, currentTurnNumber }) => {
    console.log(`game.cuurentnumber:${currentTurnNumber}`);

    userHand = hand;
    currentUpcard = upcard;
    renderPlayerHand();

    // Update discard pile if needed
    const discardPile = document.getElementById('discard-pile');
    discardPile.innerHTML = '';
    const upcardDiv = document.createElement('div');
    upcardDiv.classList.add('card');
    if (upcard.color) {
        upcardDiv.classList.add(upcard.color);
    }
    upcardDiv.textContent = (upcard.type === 'number') ? upcard.value : upcard.type;
    discardPile.appendChild(upcardDiv);

    // Check turn
    if (currentTurnNumber == userTurnNumber) {
        unfreezePage();
        // setupPlayerTurn();
    } else {
        // Check if the page is already frozen
        const overlay = document.getElementById('overlay');
        if (!overlay) {
            // If not frozen, freeze the page
            freezePage();
        }
    }
});

socket.on('invalid move', ({ message }) => {
    // Display an error message to the user
    alert(message); // You can customize this to show a modal or a notification instead
});

socket.on('game over', ({ winner }) => {
    console.log('Game over event received'); // Debugging

    // Check if the current player is the winner
    if (socket.id === winner) {
        alert(`🎉 Congratulations! You have won the game, ! 🎉`);
    } else {
        alert(`Game Over! Another player has won the game.`);
    }

    // Redirect to a game summary or home page
    window.location.href = '/list'; // Adjust the path as needed
});



// Function to freeze the page (show overlay)
function freezePage() {
    // Disable draw and next turn buttons
    // `document.getElementById('draw-card-btn').disabled = true;
    // document.getElementById('play-card-btn').disabled = true;`
    drawCardClicked = false;

    const overlay = document.createElement('div');
    overlay.id = 'overlay';
    overlay.style.position = 'fixed';
    overlay.style.top = '0';
    overlay.style.left = '0';
    overlay.style.width = '100%';
    overlay.style.height = '100%';
    overlay.style.backgroundColor = 'rgba(0, 0, 0, 0.5)';
    overlay.style.zIndex = '1000';
    overlay.style.display = 'flex';
    overlay.style.alignItems = 'center';
    overlay.style.justifyContent = 'center';
    overlay.textContent = "It's not your turn! Please wait...";
    overlay.style.color = 'white';
    overlay.style.fontSize = '24px';
    document.body.appendChild(overlay);
}

// Function to unfreeze the page (remove overlay)
function unfreezePage() {
    // Enable the "Next Turn" button
    document.getElementById('play-card-btn').disabled = false;

    // Only enable "Draw Card" button if it hasn't been clicked yet
    if (!drawCardClicked) {
        document.getElementById('draw-card-btn').disabled = false;
    }

    const overlay = document.getElementById('overlay');
    if (overlay) {
        overlay.remove();
    }
}

// Setup listeners for the player's turn
function setupPlayerTurn() {
    // At this point, the page is unfrozen, and the player can interact
    // Cards already have event listeners for attemptPlayCard.
    // The "Draw Card" and "Next Turn" buttons are enabled.
    // You can add any additional logic here if needed.
}

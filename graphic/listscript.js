const socket = io();
const createGameBtn = document.getElementById('create-game-btn');
const gameList = document.getElementById('game-list');
const createGameModal = document.getElementById('create-game-modal');
const playersCountInput = document.getElementById('players-count');
const submitGameBtn = document.getElementById('submit-game-btn');
const closeModalBtn = document.getElementById('close-modal-btn');

// Open the create game modal
createGameBtn.addEventListener('click', () => {
    createGameModal.style.display = 'block';
});

// Close the create game modal
closeModalBtn.addEventListener('click', () => {
    createGameModal.style.display = 'none';
});

// Submit the new game
submitGameBtn.addEventListener('click', () => {
    const playersCount = parseInt(playersCountInput.value);
    if (playersCount >= 2 && playersCount <= 5) {
        socket.emit('create game', { playersCount });
        createGameModal.style.display = 'none';
        playersCountInput.value = '';
    } else {
        alert('Please enter a number between 2 and 5');
    }
});

// Update game list
socket.on('update game list', (games) => {
    gameList.innerHTML = ''; // Clear the list
    games.forEach(game => {
        const gameDiv = document.createElement('div');
        gameDiv.classList.add('game-item');
        gameDiv.innerHTML = `
            <p>Game Name: ${game.name}</p>
            <p>Creator: ${game.creator}</p>
            <p>Players: ${game.currentPlayers}/${game.maxPlayers}</p>
            <button class="join-game-btn" data-game-id="${game.id}">Join Game</button>
        `;
        gameList.appendChild(gameDiv);
    });

    // Add event listeners to the join buttons
    document.querySelectorAll('.join-game-btn').forEach(button => {
        button.addEventListener('click', () => {

            const gameId = button.getAttribute('data-game-id');
            console.log(`${gameId} is username!!!!`);

            socket.emit('join game request', { gameId });
        });
    });
});

// Function to show custom dialog
function showDialog(message) {
    const dialog = document.getElementById('custom-dialog');
    const dialogMessage = document.getElementById('dialog-message');
    const dialogOkBtn = document.getElementById('dialog-ok-btn');

    dialogMessage.textContent = message;
    dialog.style.display = 'flex';

    // Close dialog on OK button click
    dialogOkBtn.addEventListener('click', () => {
        dialog.style.display = 'none';
    }, { once: true }); // Ensures the event listener is removed after one use
}

// Notify user of game join request approval
socket.on('join request response', (data) => {
    showDialog(data.message);
});

// Emit user login event when the page loads
document.addEventListener('DOMContentLoaded', () => {
    const username = localStorage.getItem('username');
    console.log(`${username} is username!!!!`);

    if (username) {
        socket.emit('user login', username);
    } else {
        alert('No username found. Please log in again.');
        window.location.href = '/'; // Redirect to login page if no username is found
    }
});



// Handle incoming join requests (only for game creators)
socket.on('join request', ({ gameId, requesterId,username }) => {
    showJoinRequestDialog(gameId, requesterId,username);
});

// Function to show the join request dialog
function showJoinRequestDialog(gameId, requesterId,username) {
    const dialog = document.getElementById('custom-dialog');
    const dialogMessage = document.getElementById('dialog-message');
    const dialogOkBtn = document.getElementById('dialog-ok-btn');
    
    // Customize dialog for join request
    dialogMessage.textContent = `User with name ${username} wants to join your game. Do you accept?`;
    dialog.style.display = 'flex';

    // Accept button
    const acceptButton = document.createElement('button');
    acceptButton.textContent = 'Accept';
    acceptButton.addEventListener('click', () => {
        socket.emit('join request response', { gameId, requesterId, accept: true });
        dialog.style.display = 'none';
    });

    // Reject button
    const rejectButton = document.createElement('button');
    rejectButton.textContent = 'Reject';
    rejectButton.addEventListener('click', () => {
        socket.emit('join request response', { gameId, requesterId, accept: false });
        dialog.style.display = 'none';
    });

    // Add buttons to the dialog
    const dialogButtonsContainer = document.createElement('div');
    dialogButtonsContainer.appendChild(acceptButton);
    dialogButtonsContainer.appendChild(rejectButton);
    dialogMessage.appendChild(dialogButtonsContainer);

    // Remove the buttons after the dialog is closed
    dialogOkBtn.addEventListener('click', () => {
        dialogMessage.removeChild(dialogButtonsContainer);
    }, { once: true });
}

socket.on('start game', ({ gameId }) => {
    
    localStorage.setItem('idgame', gameId);

    window.location.href = `/game/${gameId}`;
});

socket.on('game removed', (data) => {
    alert(data.message); // Replace with your custom dialog if necessary
    window.location.href = '/list'; // Redirect players to the list page
});


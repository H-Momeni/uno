const socket = io();


document.addEventListener('DOMContentLoaded', () => {
    const idgame = localStorage.getItem('idgame');
    console.log(`${idgame} is idgame!!!!`);
    socket.emit('creat playboard', { idgame: idgame });
});

socket.on('initial hand', ({ hand, upcard, turnNumber, currentTurnNumber }) => {
    // Update the discard pile with upcard
    const discardPile = document.getElementById('discard-pile');
    discardPile.innerHTML = ''; // Clear previous content if any
    const upcardDiv = document.createElement('div');
    upcardDiv.classList.add('card');
    if (upcard.color) {
      upcardDiv.classList.add(upcard.color);
    }
    upcardDiv.textContent = (upcard.type === 'number') ? upcard.value : upcard.type;
    discardPile.appendChild(upcardDiv);
  
    // Display the player's hand
    const playerCardsContainer = document.getElementById('player-cards');
    playerCardsContainer.innerHTML = '';
    hand.forEach(card => {
      const cardElem = document.createElement('div');
      cardElem.classList.add('card');
      if (card.color) {
        cardElem.classList.add(card.color);
      }
      cardElem.textContent = (card.type === 'number') ? card.value : card.type;
      playerCardsContainer.appendChild(cardElem);
    });
  
    // Update turn indicator (if turnNumber = 1, maybe it's the player's turn)
    document.getElementById('current-turn-indicator').textContent = `Your turn number is: ${turnNumber}`;
    if(currentTurnNumber==turnNumber){
        unfreezePage();
        setupPlayerTurn();
    }else{
        freezePage();
    }
});


// socket.on('player hand', () => {
//     console.log("hi your turn ");
//     freezePage();
// });

// Function to freeze the page
function freezePage() {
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

// Function to unfreeze the page
function unfreezePage() {
    const overlay = document.getElementById('overlay');
    if (overlay) {
        overlay.remove();
    }
}

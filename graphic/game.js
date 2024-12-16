const socket = io();


document.addEventListener('DOMContentLoaded', () => {
    const idgame = localStorage.getItem('idgame');
    console.log(`${idgame} is idgame!!!!`);
    socket.emit('creat playboard', { idgame: idgame });
});

socket.on('initial hand', ({ hand, upcard, turnNumber }) => {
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
  });

const socket = io();

// socket.on('receive cards', ({ cards }) => {
//     const cardsContainer = document.getElementById('cards-container');
//     cards.forEach(card => {
//         const cardDiv = document.createElement('div');
//         cardDiv.classList.add('card');
//         cardDiv.textContent = `${card.color || 'wild'} ${card.value}`;
//         cardsContainer.appendChild(cardDiv);
//     });
// });


const playerCardsContainer = document.getElementById('player-cards');

socket.on('receive cards', ({ cards }) => {
    console.log('Your cards:', cards); // Debug: Show cards in console
    displayCards(cards);
});

function displayCards(cards) {
    playerCardsContainer.innerHTML = ''; // Clear previous cards
    cards.forEach(card => {
        const cardDiv = document.createElement('div');
        cardDiv.classList.add('card');
        cardDiv.textContent = `${card.color ? card.color : 'Wild'} ${card.value}`;
        playerCardsContainer.appendChild(cardDiv);
    });
}

document.addEventListener('DOMContentLoaded', () => {
    const idgame = localStorage.getItem('idgame');
    console.log(`${idgame} is idgame!!!!`);
    socket.emit('creat playboard', { idgame: idgame });
});



socket.on('receive cards', ({ cards }) => {
    const cardsContainer = document.getElementById('cards-container');
    cards.forEach(card => {
        const cardDiv = document.createElement('div');
        cardDiv.classList.add('card');
        cardDiv.textContent = `${card.color || 'wild'} ${card.value}`;
        cardsContainer.appendChild(cardDiv);
    });
});

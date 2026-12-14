import './styles.css';

// Phones open the same site with ?room=CODE and get the controller; the TV gets the game.
const params = new URLSearchParams(location.search);
const room = params.get('room');
const app = document.getElementById('app');

if (room) {
  import('./phone.js').then(({ startPhone }) => startPhone(app, room.trim().toUpperCase()));
} else {
  app.className = 'tv';
  import('./tv.js').then(({ startTV }) => startTV(app));
}

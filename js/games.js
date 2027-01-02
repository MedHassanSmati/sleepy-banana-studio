// Every game on the site. This is the only place to change a name, a text, a link or a trailer.
// trailer: put 'media/dead-lift-trailer.mp4' here and it takes the place of the Coming soon picture.
// Also swap media/dead-lift.jpg for the first frame of the trailer.
// discord: put a game's own server here. Without one, the button goes to the studio's server.
// tv: the same film, small and silent, for the toy television. Without it the television plays the trailer.
// page: true = people can open the game's page. It needs one picture per line of pics in media/shots, and a link to #the-id in index.html.
export const DISCORD = 'https://discord.gg/zybdasuHT5';
export default [
  { id: 'carry-me', name: 'Carry Me', up: 0, play: null, store: null, trailer: null, discord: null, status: 'Coming soon, for the web.',
    text: 'Two players, one very bad plan. The big one runs. The small one sits on his shoulders and holds the only gun.',
    how: ['One of you is the legs. One of you is the gun. You are chained together.', 'Turn too hard and the rider falls off. Go back and pick him up.', 'Play alone, side by side on one computer, or online with a friend.'],
    look: ['#4a1f86', '#ffffff', '#ffb52e'], pics: ['Wave four at the fair', 'The ticket booth is no safer', 'Popcorn and trouble', 'Pick your heroes'] },
  { id: 'last-street', name: 'The Last Street', up: 0, play: null, store: null, trailer: null, discord: null, status: 'Coming soon, for phones and the web.',
    text: 'You are the plague doctor. Knock on every door, light a candle, look closely, and decide who is sick.',
    how: ['Hold a candle to the eyes. Put the glass on the skin. Listen.', 'Two signs mean plague. One sign means think again.', 'A wrong word from you costs somebody their life.'],
    look: ['#17181d', '#efe0bf', '#d8492f'], pics: ['London, at night', 'Choose a door', 'Everyone says they feel fine', 'The candle does not lie'] },
  { id: 'dead-lift', name: "Elevator: Don't Let Them In", up: 0, play: null, store: null, trailer: null, discord: null, status: 'Coming soon, for phones and the web.',
    text: 'You run the lift in a haunted hotel. Let the guests in. Shut the doors before the other ones arrive.',
    how: ['Wait for the guests as long as you dare.', 'Some of them only look like guests.', 'The doors can jam. The lights can go. Keep pressing.'],
    look: ['#0b2422', '#e2f2e8', '#e8452e'], pics: ['Hotel Bellmere', 'Doors closed, just in time', 'The light goes out', 'Do not open'] },
  { id: 'deadweight', name: 'Deadweight Delivery', short: 'Deadweight', up: 0, page: true, play: 'https://playgama.ai/play/evc4legldohjao', store: null, trailer: 'media/deadweight-trailer.mp4', tv: 'media/deadweight-tv.mp4', discord: null, status: 'Out now. Free in your browser, on phones and computers.',
    text: 'Pack the truck, tie it down, then drive like the eggs are paid for. They are.',
    how: ['Fit the cargo on the bed and find the balance.', 'Tie the ropes. Then add one more rope.', 'Hills, bridges, holes and one very large loop. Whatever arrives gets paid.'],
    look: ['#a5dcf7', '#3a1f0f', '#e23a2a'], pics: ['Pack it well', 'Careful with the eggs', 'Somebody ordered this at the beach', 'And this in the snow', 'We also deliver to the moon', 'Fifteen vehicles. This one is the quiet one'] },
  { id: 'moon-loop', name: 'Moon Loop', up: 0, play: null, store: null, trailer: null, discord: null, status: 'Coming soon, for the web.',
    text: 'The moon is filthy. Sweep a loop around it and everything inside is yours, until somebody cuts your line.',
    how: ['Leave home, draw a loop, get back. Now it is clean, and it is yours.', 'Cross a rival\'s line and he loses everything he drew.', 'Pick a cleaner. There is a grandma, a duck, and of course a banana.'],
    look: ['#1a1742', '#ffffff', '#35d07f'], pics: ['It needs a wash', 'Out for a loop', 'Clean, and yours', 'Pirates have brooms too'] },
  { id: 'bunny-hop', name: 'Bunny Hop', up: 1, play: null, store: null, trailer: null, discord: null, status: 'Coming soon, for Android phones.',
    text: 'Hop one bunny over another and send it home. A calm puzzle with a whole park to grow.',
    how: ['Hop over a neighbour and it goes home.', 'Keep hopping with the same bunny for a combo.', 'Spend your coins on a park, a fountain and very small hats.'],
    look: ['#8ed45f', '#173a10', '#1f5fd0'], pics: ['The garden', 'Dressed up for level 21', 'Your bunny park', 'The forest'] },
  { id: 'marble-hop', name: 'Marble Hop', up: 1, play: null, store: null, trailer: null, discord: null, status: 'Coming soon, for Android phones.',
    text: 'The old peg game, with glass marbles, a cosy room, and a marble race when you need a break.',
    how: ['Jump a marble over another one and take it off the board.', 'New marbles roll in after every turn, so plan ahead.', 'Collect marbles, fill the room, then race them.'],
    look: ['#0c5129', '#fff3d6', '#f5b81c'], pics: ['The board', 'Level 7', 'The marble race', 'The marble room'] },
];

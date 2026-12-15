Optional custom sound files go here (mp3 / wav / ogg), same as the family game night games.

The game ships with built-in synthesized sounds, so this folder can stay empty.
To override a sound, drop a file here and point to it in game/config.json -> "sounds", e.g.

  "freeze": "/sounds/freeze.mp3"

Leave a name empty ("") to use the built-in sound.
One file can hold several sounds: add #t=START,END (seconds) to play only that part, e.g.
  "wake": "/sounds/effects.mp3#t=0.30,0.95"

Sound names:
  ambience     music on the TV while a game is being played: loops until someone wins (silent without
               a file). game/config.json -> "musicVolume" sets how loud it is, 0 to 1
  start        a new game starts
  hidden       the children finish hiding / finish moving (the Seeker's turn begins)
  roll         the die is rolled
  step         the lantern moves one stone
  fork         the lantern stops at a fork
  freeze       a child is caught in the light
  wake         a frozen child is woken up
  childrenWin  the children win
  seekerWin    the Seeker wins

The TV has a sound on/off button (or press M).

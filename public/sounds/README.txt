Sound files go here (mp3 / wav / ogg), same as the family game night games.

Every sound also has a built-in synthesized version, so any of these files can be taken out.
To change a sound, drop a file here and point to it in game/config.json -> "sounds", e.g.

  "freeze": "/sounds/freeze.mp3"

Leave a name empty ("") to use the built-in sound.
One file can hold several sounds: add #t=START,END (seconds) to play only that part, e.g.
  "wake": "/sounds/effects.mp3#t=0.30,0.95"

Sound names:
  menu         sound on the TV before and between games: loops until a game starts (silent without a
               file). It starts at the first click or key press, because browsers block sound before that
  ambience     music on the TV while a game is being played: loops until someone wins (silent without
               a file). game/config.json -> "musicVolume" sets how loud this and menu are, 0 to 1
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

Where the files came from:
  forest-music.mp3   Erick's own song
  everything else    made from recordings by Nicholas A. Judy (The Designer's Choice), released as CC0 /
                     public domain, free to use with no credit needed:
                     https://archive.org/details/designers-choice-complete
    menu-night-crickets    "Crickets, Evening"
    owl-start              "Owl, Whistle, Tawny"
    children-hide-rustle   "Bush, Rustle"
    dice-roll              "Dice Rolls On Wooden Surface"
    lantern-step           "Footsteps, Leaves"
    fork-in-path, child-wakes, children-win    "Kalimba, Notes", arranged and tuned to the forest song
    child-frozen           "Meditation Chime, Ring", tuned to the forest song
    seeker-wins            "Kalimba, Notes" and "Meditation Chime, Ring", tuned to the forest song

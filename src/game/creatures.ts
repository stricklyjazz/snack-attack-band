import { GameObjects, Scene, Time } from 'phaser'

export interface Creature {
  body: GameObjects.Container
  sing: () => void
}

// Call this inside the scene's preload() so the pictures load first
export function preloadCookie(scene: Scene) {
  scene.load.image('cookie-idle', '/characters/cookie_idle.png')
  scene.load.image('cookie-sing', '/characters/cookie_sing.png')
}

// The cookie singer, built from your own artwork
export function createCookie(scene: Scene, x: number, y: number): Creature {
  const feetY = 120
  const size = 0.42

  const idleImage = scene.add
    .image(0, feetY, 'cookie-idle')
    .setOrigin(0.5, 1)
    .setScale(size)

  const singImage = scene.add
    .image(0, feetY, 'cookie-sing')
    .setOrigin(0.5, 1)
    .setScale(size)
    .setVisible(false)

  const body = scene.add.container(x, y, [idleImage, singImage])

  let timer: Time.TimerEvent | undefined

  // Show the open mouth briefly, then go back to the smile
  function sing() {
    timer?.remove(false)
    idleImage.setVisible(false)
    singImage.setVisible(true)
    timer = scene.time.delayedCall(350, () => {
      singImage.setVisible(false)
      idleImage.setVisible(true)
    })
  }

  return { body, sing }
}
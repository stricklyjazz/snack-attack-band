import { GameObjects, Scene, Tweens } from 'phaser'

// The letters we practice first: the "home row"
const LETTERS = ['f', 'j', 'd', 'k', 's', 'l', 'a']
const CREATURE_Y = 370
const LETTER_X = 400

export class StageScene extends Scene {
  private creature!: GameObjects.Container
  private letterText!: GameObjects.Text
  private scoreText!: GameObjects.Text
  private messageText!: GameObjects.Text
  private bounceTween?: Tweens.Tween
  private currentLetter = 'f'
  private score = 0

  constructor() {
    super('StageScene')
  }

  create() {
    this.cameras.main.setBackgroundColor('#2b1b4d')

    // The stage floor and its glowing front edge
    this.add.rectangle(400, 540, 800, 140, 0x4a2c7a)
    this.add.rectangle(400, 470, 800, 8, 0xffd166)

    this.add
      .text(400, 40, 'Snack Attack Band', {
        fontSize: '32px',
        color: '#ffffff',
      })
      .setOrigin(0.5)

    this.scoreText = this.add.text(20, 20, 'Stars: 0', {
      fontSize: '28px',
      color: '#ffd166',
    })

    // The big letter to type
    this.letterText = this.add
      .text(LETTER_X, 150, this.currentLetter.toUpperCase(), {
        fontSize: '120px',
        fontStyle: 'bold',
        color: '#ffd166',
      })
      .setOrigin(0.5)

    // Friendly feedback message under the letter
    this.messageText = this.add
      .text(400, 235, 'Press the letter on your keyboard!', {
        fontSize: '26px',
        color: '#ffffff',
      })
      .setOrigin(0.5)

    this.creature = this.createCreature(400, CREATURE_Y)

    // Idle wiggle: tilt left and right forever
    this.tweens.add({
      targets: this.creature,
      angle: { from: -6, to: 6 },
      duration: 600,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    })

    // Listen for key presses
    this.input.keyboard?.on('keydown', this.handleKey, this)
  }

  private handleKey(event: KeyboardEvent) {
    // Ignore keys like Shift, Enter, or Space (their names are longer than 1 character)
    if (event.key.length !== 1) return

    const pressed = event.key.toLowerCase()

    if (pressed === this.currentLetter) {
      this.onCorrect()
    } else {
      this.onWrong()
    }
  }

  private onCorrect() {
    this.score += 1
    this.scoreText.setText(`Stars: ${this.score}`)
    this.messageText.setText('Great job!')

    // Creature jumps
    this.bounceTween?.stop()
    this.creature.setY(CREATURE_Y)
    this.bounceTween = this.tweens.add({
      targets: this.creature,
      y: CREATURE_Y - 60,
      duration: 150,
      yoyo: true,
      ease: 'Quad.easeOut',
    })

    this.showNextLetter()
  }

  private onWrong() {
    this.messageText.setText(
      `Try again! Find the ${this.currentLetter.toUpperCase()} key.`,
    )

    // Gentle shake of the letter
    this.tweens.killTweensOf(this.letterText)
    this.letterText.setX(LETTER_X)
    this.tweens.add({
      targets: this.letterText,
      x: LETTER_X + 12,
      duration: 60,
      yoyo: true,
      repeat: 2,
      onComplete: () => this.letterText.setX(LETTER_X),
    })
  }

  private showNextLetter() {
    // Pick a random letter that is different from the current one
    let next = this.currentLetter
    while (next === this.currentLetter) {
      next = LETTERS[Math.floor(Math.random() * LETTERS.length)]
    }
    this.currentLetter = next
    this.letterText.setText(next.toUpperCase())
  }

  private createCreature(x: number, y: number) {
    const body = this.add.ellipse(0, 0, 160, 180, 0xff9f1c)
    const leftEye = this.add.circle(-30, -25, 14, 0xffffff)
    const rightEye = this.add.circle(30, -25, 14, 0xffffff)
    const leftPupil = this.add.circle(-30, -25, 6, 0x000000)
    const rightPupil = this.add.circle(30, -25, 6, 0x000000)
    const mouth = this.add.ellipse(0, 30, 50, 36, 0x7a1f1f)

    return this.add.container(x, y, [
      body,
      leftEye,
      rightEye,
      leftPupil,
      rightPupil,
      mouth,
    ])
  }
}
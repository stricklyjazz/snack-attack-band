import { GameObjects, Scene, Tweens } from 'phaser'
import { Lesson } from './lesson'

const CREATURE_Y = 370
const LETTER_X = 400

export class StageScene extends Scene {
  private creature!: GameObjects.Container
  private letterText!: GameObjects.Text
  private progressText!: GameObjects.Text
  private messageText!: GameObjects.Text
  private overlay!: GameObjects.Container
  private overlayStars!: GameObjects.Text
  private overlaySummary!: GameObjects.Text
  private bounceTween?: Tweens.Tween
  private lesson = new Lesson()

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

          this.progressText = this.add
      .text(400, 540, '', {
        fontSize: '32px',
        color: '#ffd166',
      })
      .setOrigin(0.5)

    this.letterText = this.add
      .text(LETTER_X, 150, '', {
        fontSize: '120px',
        fontStyle: 'bold',
        color: '#ffd166',
      })
      .setOrigin(0.5)

    this.messageText = this.add
      .text(400, 235, '', {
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

    this.createOverlay()
    this.startLesson()

    this.input.keyboard?.on('keydown', this.handleKey, this)
  }

  private startLesson() {
    this.lesson = new Lesson()
    this.overlay.setVisible(false)
    this.letterText.setText(this.lesson.currentLetter.toUpperCase())
    this.messageText.setText('Press the letter on your keyboard!')
    this.updateProgress()
  }

  private updateProgress() {
    this.progressText.setText(
      `Letters: ${this.lesson.correctCount} / ${this.lesson.total}`,
    )
  }

  private handleKey(event: KeyboardEvent) {
    // While the "Lesson complete!" screen is showing, Enter starts a new lesson
    if (this.overlay.visible) {
      if (event.key === 'Enter') this.startLesson()
      return
    }

    const result = this.lesson.press(event.key)
    if (result === 'correct') this.onCorrect()
    else if (result === 'wrong') this.onWrong()
  }

  private onCorrect() {
    this.updateProgress()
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

    if (this.lesson.isComplete) {
      // Short pause so the last jump can be seen
      this.time.delayedCall(500, () => this.finishLesson())
    } else {
      this.letterText.setText(this.lesson.currentLetter.toUpperCase())
    }
  }

  private onWrong() {
    this.messageText.setText(
      `Try again! Find the ${this.lesson.currentLetter.toUpperCase()} key.`,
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

  private finishLesson() {
    const stars = this.lesson.stars
    this.overlayStars.setText('★'.repeat(stars) + '☆'.repeat(3 - stars))
    this.overlaySummary.setText(
      `Letters typed: ${this.lesson.total}   Wrong keys: ${this.lesson.mistakeCount}`,
    )
    this.overlay.setVisible(true)
  }

  private createOverlay() {
    const dim = this.add.rectangle(400, 300, 800, 600, 0x000000, 0.8)

    const title = this.add
      .text(400, 170, 'Lesson complete!', {
        fontSize: '56px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5)

    this.overlayStars = this.add
      .text(400, 260, '', { fontSize: '72px', color: '#ffd166' })
      .setOrigin(0.5)

    this.overlaySummary = this.add
      .text(400, 340, '', { fontSize: '26px', color: '#ffffff' })
      .setOrigin(0.5)

    const button = this.add
      .rectangle(400, 440, 260, 70, 0xff9f1c)
      .setInteractive({ useHandCursor: true })
    button.on('pointerdown', () => this.startLesson())

    const buttonLabel = this.add
      .text(400, 440, 'Play again', {
        fontSize: '32px',
        fontStyle: 'bold',
        color: '#2b1b4d',
      })
      .setOrigin(0.5)

    this.overlay = this.add
      .container(0, 0, [
        dim,
        title,
        this.overlayStars,
        this.overlaySummary,
        button,
        buttonLabel,
      ])
      .setDepth(10)
      .setVisible(false)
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
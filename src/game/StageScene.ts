import { GameObjects, Scene } from 'phaser'

export class StageScene extends Scene {
  private creature!: GameObjects.Container

  constructor() {
    super('StageScene')
  }

  create() {
    this.cameras.main.setBackgroundColor('#2b1b4d')

    // The stage floor and its glowing front edge
    this.add.rectangle(400, 540, 800, 140, 0x4a2c7a)
    this.add.rectangle(400, 470, 800, 8, 0xffd166)

    this.add
      .text(400, 60, 'Snack Attack Band', {
        fontSize: '40px',
        color: '#ffffff',
      })
      .setOrigin(0.5)

    this.creature = this.createCreature(400, 370)

    // Idle wiggle: tilt left and right forever
    this.tweens.add({
      targets: this.creature,
      angle: { from: -6, to: 6 },
      duration: 600,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    })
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
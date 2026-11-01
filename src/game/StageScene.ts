import { Scene } from 'phaser'

export class StageScene extends Scene {
  constructor() {
    super('StageScene')
  }

  create() {
    this.cameras.main.setBackgroundColor('#2b1b4d')

    this.add
      .text(400, 300, 'Snack Attack Band', {
        fontSize: '48px',
        color: '#ffffff',
      })
      .setOrigin(0.5)
  }
}
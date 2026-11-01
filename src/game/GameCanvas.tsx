import { useEffect, useRef } from 'react'
import { AUTO, Game, Scale } from 'phaser'
import { StageScene } from './StageScene'

export function GameCanvas() {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!containerRef.current) return

    const game = new Game({
      type: AUTO,
      parent: containerRef.current,
      width: 800,
      height: 600,
      scene: [StageScene],
      scale: {
        mode: Scale.FIT,
        autoCenter: Scale.CENTER_BOTH,
      },
    })

    return () => {
      game.destroy(true)
    }
  }, [])

  return <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
}
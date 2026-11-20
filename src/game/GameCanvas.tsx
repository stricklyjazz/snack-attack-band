import { useEffect, useRef } from 'react'
import { AUTO, Game, Scale } from 'phaser'
import { StageScene } from './StageScene'
import TitleScene from './TitleScene'
import WorldPickerScene from './WorldPickerScene'
import NewKeysScene from './NewKeysScene'
import LessonScene from './LessonScene'
import SongCompleteScene from './SongCompleteScene'
import PauseScene from './PauseScene'
import SettingsScene from './SettingsScene'
import HandColorScene from './HandColorScene'
import BossScene from './BossScene'
import BossDefeatedScene from './BossDefeatedScene'
import NewMemberScene from './NewMemberScene'
import MeetBandScene from './MeetBandScene'
import SnackimalPopupScene from './SnackimalPopupScene'
import SnackimalsScene from './SnackimalsScene'
import SongWorldScene from './SongWorldScene'
import MySongCompleteScene from './MySongCompleteScene'
import CharacterMakerScene from './CharacterMakerScene'
import PizzaBossScene from './PizzaBossScene'
import IceCreamBossScene from './IceCreamBossScene'
import FruitBossScene from './FruitBossScene'
import CheeseBossScene from './CheeseBossScene'
import FinaleBossScene from './FinaleBossScene'
import BrainFreezeJoinScene from './BrainFreezeJoinScene'
import EndingScene from './EndingScene'
import { attachSounds } from './sound'

export function GameCanvas() {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!containerRef.current) return

    const game = new Game({
      type: AUTO,
      parent: containerRef.current,
      // Same size as the mockups. Scale.FIT shrinks it to fit the window.
      width: 1920,
      height: 1080,
      // The first scene in this list is the one that shows first.
      scene: [TitleScene, WorldPickerScene, NewKeysScene, LessonScene, SongCompleteScene, PauseScene, SettingsScene, HandColorScene, BossScene, BossDefeatedScene, NewMemberScene, MeetBandScene, SnackimalPopupScene, SnackimalsScene, SongWorldScene, MySongCompleteScene, CharacterMakerScene, PizzaBossScene, IceCreamBossScene, FruitBossScene, CheeseBossScene, FinaleBossScene, BrainFreezeJoinScene, EndingScene, StageScene],
      scale: {
        mode: Scale.FIT,
        autoCenter: Scale.CENTER_BOTH,
      },
    })

    // music for menus, button and screen sounds, volumes from Settings (see sound.ts)
    attachSounds(game)

    return () => {
      game.destroy(true)
    }
  }, [])

  return <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
}

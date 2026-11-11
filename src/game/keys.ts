import Phaser from 'phaser';

/*
 * Listen to the keyboard straight from the browser window while a scene is
 * running (more reliable than Phaser's keyboard in screens opened on top of
 * other screens). Stops listening automatically when the scene closes.
 */
export function onWindowKey(scene: Phaser.Scene, handler: (e: KeyboardEvent) => void) {
  const listener = (e: KeyboardEvent) => {
    if (!scene.scene.isActive()) return; // paused, sleeping or closed
    handler(e);
  };
  window.addEventListener('keydown', listener);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => window.removeEventListener('keydown', listener));
}

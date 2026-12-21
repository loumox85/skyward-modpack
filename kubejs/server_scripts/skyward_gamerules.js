// Skyward : sons de boss (Wither, dragon) locaux au lieu de globaux. Applique a chaque demarrage et /reload.
ServerEvents.loaded(event => {
  event.server.runCommandSilent('gamerule globalSoundEvents false')
  console.info('[skyward] gamerule globalSoundEvents = false')
})

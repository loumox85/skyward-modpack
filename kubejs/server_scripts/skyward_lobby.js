// Skyward : sol du lobby (spawn a Y=76). Ne fait rien si la plateforme existe deja.
ServerEvents.loaded(event => {
  const run = c => event.server.runCommandSilent(c)
  run('execute in mvforge:lobby run forceload add -16 -16 16 16')
  event.server.scheduleInTicks(100, () => {
    if (run('execute in mvforge:lobby if block 0 75 0 minecraft:air') > 0) {
      run('execute in mvforge:lobby run fill -5 75 -5 5 75 5 minecraft:smooth_stone')
    }
    const ok = run('execute in mvforge:lobby if block 0 75 0 minecraft:smooth_stone') > 0
    console.info('[skyward] plateforme lobby : ' + (ok ? 'OK' : 'ABSENTE'))
    run('execute in mvforge:lobby run forceload remove -16 -16 16 16')
  })
})

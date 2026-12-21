// Skyward : message dans le chat quand un Wither ou le dragon de l'Ender meurt (a la place du son global).
// Chaque joueur peut le couper : /bossmessages off   (on pour le remettre). Recharger : /reload
const BOSSES = { 'minecraft:wither': 'un Wither', 'minecraft:ender_dragon': 'le dragon de l\'Ender' }

Object.keys(BOSSES).forEach(id => {
  EntityEvents.death(id, event => {
    const killer = event.source.player ? event.source.player.displayName : null
    const what = BOSSES[id]
    const msg = Text.gold('★ ').append(killer ? killer : Text.gray('Quelqu\'un'))
      .append(Text.gold(' a tue ' + what + ' !')).italic()
    event.server.players.forEach(p => {
      if (!p.persistentData.getBoolean('skywardBossMessagesOff')) p.tell(msg)
    })
    console.info('[skyward] boss tue : ' + id)
  })
})

ServerEvents.commandRegistry(event => {
  const { commands: Commands } = event
  const set = (ctx, off) => {
    ctx.source.player.persistentData.putBoolean('skywardBossMessagesOff', off)
    ctx.source.player.tell(off ? 'Messages de boss coupes.' : 'Messages de boss actives.')
    return 1
  }
  event.register(Commands.literal('bossmessages')
    .then(Commands.literal('on').executes(ctx => set(ctx, false)))
    .then(Commands.literal('off').executes(ctx => set(ctx, true))))
})

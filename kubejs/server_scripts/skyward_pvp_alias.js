// Skyward : alias /pvp (mode combat) et /chill (mode paix) pour le mod Combat Toggle.
// Ils lancent "/combattoggle set <joueur> combat|peace" avec les droits du serveur (le delai de Combat Toggle reste applique).
ServerEvents.commandRegistry(event => {
  const { commands: Commands } = event
  const alias = (nom, mode, ok, ko) => event.register(
    Commands.literal(nom).executes(ctx => {
      const p = ctx.source.player
      if (p == null) return 0
      // le pseudo est recopie dans une commande lancee avec les droits du serveur : on refuse tout pseudo inhabituel
      if (!/^[A-Za-z0-9_]{3,16}$/.test(String(p.username))) { p.tell('§cPseudo non pris en charge par /' + nom + ' : utilise /combattoggle.'); return 0 }
      const r = ctx.source.server.runCommandSilent('combattoggle set ' + p.username + ' ' + mode)
      p.tell(r > 0 ? ok : ko)
      return r > 0 ? 1 : 0
    })
  )
  alias('pvp', 'combat', '§c⚔ Mode combat activé : tu peux te battre contre les joueurs en mode combat.', '§7Impossible pour l\'instant : déjà en mode combat, ou délai en cours.')
  alias('chill', 'peace', '§a☕ Mode paix activé : plus de combat entre joueurs pour toi.', '§7Impossible pour l\'instant : déjà en paix, en combat récent ou délai en cours.')
})

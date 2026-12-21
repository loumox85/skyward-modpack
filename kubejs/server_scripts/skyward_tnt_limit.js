// Skyward : anti-crash TNT. Au-dela de 60 TNT amorces en 5 secondes, les suivants sont supprimes.
// Evite le blocage du serveur (watchdog) par une chaine d'explosions. Seuil modifiable ci-dessous.
const TNT_MAX = 60, TNT_FENETRE_MS = 5000
let tntRecents = []
EntityEvents.spawned('minecraft:tnt', event => {
  const now = Date.now()
  tntRecents = tntRecents.filter(t => now - t < TNT_FENETRE_MS)
  if (tntRecents.length >= TNT_MAX) { event.cancel(); return }
  tntRecents.push(now)
})

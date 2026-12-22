// Skyward : anti-crash par accumulation d'entites et TNT en file d'attente. Remplace skyward_tnt_limit.js.
// - TNT allumee en trop : elle attend son tour et explose un peu plus tard.
// - Wagonnet, bateau ou porte-armure en trop : pose refusee, l'objet reste au joueur (ou tombe au sol si un distributeur l'a lance).
// - Le reste en trop (projectiles, sable, objets, mobs) n'apparait pas. Ce qui est deja dans le monde n'est jamais supprime,
//   sauf les wagonnets de TNT recharges par dizaines (voir RAFALE). Les joueurs ne sont jamais concernes.
// Chiffres modifiables ci-dessous, puis redemarrer le serveur. Chaque blocage est note dans logs/latest.log ("anti-crash").

// Maximum par chunk (16 x 16 blocs).
const MAX_PAR_CHUNK = {
  wagonnetsTnt: 8,
  vehicules: 30,        // wagonnets et bateaux, tous types confondus
  projectiles: 100,     // fleches, boules de neige, perles, potions...
  portesArmures: 50,
  blocsQuiTombent: 300, // sable, gravier
  objetsAuSol: 500,     // piles au sol
  memeMob: 80           // mobs et animaux d'une meme espece
}
// Wagonnets de TNT, sur tout le serveur : maximum dans la duree donnee.
const RAFALE = 20, RAFALE_MS = 5000
// TNT allumee, sur tout le serveur : maximum dans la duree donnee, puis file d'attente. Au-dela de la file, elle est supprimee.
const TNT_MAX = 60, TNT_FENETRE_MS = 5000, TNT_FILE = 2000

const $AABB = Java.loadClass('net.minecraft.world.phys.AABB')
const $WagonnetTnt = Java.loadClass('net.minecraft.world.entity.vehicle.MinecartTNT')
const $Wagonnet = Java.loadClass('net.minecraft.world.entity.vehicle.AbstractMinecart')
const $Bateau = Java.loadClass('net.minecraft.world.entity.vehicle.Boat')
const $Projectile = Java.loadClass('net.minecraft.world.entity.projectile.Projectile')
const $PorteArmure = Java.loadClass('net.minecraft.world.entity.decoration.ArmorStand')
const $BlocTombant = Java.loadClass('net.minecraft.world.entity.item.FallingBlockEntity')
const $Objet = Java.loadClass('net.minecraft.world.entity.item.ItemEntity')
const $Tnt = Java.loadClass('net.minecraft.world.entity.item.PrimedTnt')
const $Mob = Java.loadClass('net.minecraft.world.entity.Mob')
const $Entite = Java.loadClass('net.minecraft.world.entity.Entity')
const $Main = Java.loadClass('net.minecraft.world.InteractionHand')
const $Texte = Java.loadClass('net.minecraft.network.chat.Component')
const $Position = Java.loadClass('net.minecraft.core.BlockPos')
const $Blocs = Java.loadClass('net.minecraft.world.level.block.Blocks')

let recents = [], dernierMessage = 0, bloquees = 0, erreurNotee = false
let tntRecentes = [], file = [], liberee = null // liberee : la TNT de la file en train d'apparaitre
let clic = null, aRendre = [], aPoser = []

function compter(niveau, entite, filtre) {
  const x = Math.floor(entite.getX() / 16) * 16, z = Math.floor(entite.getZ() / 16) * 16
  const zone = new $AABB(x, niveau.getMinBuildHeight() - 64, z, x + 16, niveau.getMaxBuildHeight() + 64, z + 16)
  return niveau.getEntitiesOfClass($Entite, zone, filtre).size()
}

function tropDeWagonnetsTnt(niveau, e, chargee) {
  const maintenant = Date.now()
  recents = recents.filter(r => maintenant - r < RAFALE_MS)
  if (recents.length >= RAFALE) return true
  if (!chargee && compter(niveau, e, o => o instanceof $WagonnetTnt) >= MAX_PAR_CHUNK.wagonnetsTnt) return true
  recents.push(maintenant)
  return false
}

function trop(niveau, e, chargee) {
  if (e instanceof $WagonnetTnt) return tropDeWagonnetsTnt(niveau, e, chargee)
  if (chargee || e.isOnPortalCooldown()) return false // deja dans le monde, ou arrive d'un portail
  if (e instanceof $Mob) return compter(niveau, e, o => o.getType() == e.getType()) >= MAX_PAR_CHUNK.memeMob
  if (e instanceof $Objet) return compter(niveau, e, o => o instanceof $Objet) >= MAX_PAR_CHUNK.objetsAuSol
  if (e instanceof $Projectile) return compter(niveau, e, o => o instanceof $Projectile) >= MAX_PAR_CHUNK.projectiles
  if (e instanceof $BlocTombant) return compter(niveau, e, o => o instanceof $BlocTombant) >= MAX_PAR_CHUNK.blocsQuiTombent
  if (e instanceof $Wagonnet || e instanceof $Bateau)
    return compter(niveau, e, o => o instanceof $Wagonnet || o instanceof $Bateau) >= MAX_PAR_CHUNK.vehicules
  if (e instanceof $PorteArmure) return compter(niveau, e, o => o instanceof $PorteArmure) >= MAX_PAR_CHUNK.portesArmures
  return false
}

function noter(niveau, e, quoi) {
  bloquees++
  const instant = Date.now()
  if (instant - dernierMessage < 10000) return
  dernierMessage = instant
  const joueur = niveau.getNearestPlayer(e, 64)
  console.warn('[skyward] anti-crash : ' + e.getType() + ' ' + quoi + ' en ' + Math.floor(e.getX()) + ' ' + Math.floor(e.getY()) + ' ' + Math.floor(e.getZ())
    + ' (' + niveau.dimension + '), joueur proche : ' + (joueur == null ? 'aucun' : joueur.getGameProfile().getName()) + ', total : ' + bloquees)
}

// Vrai si la TNT ne doit pas apparaitre maintenant.
function tntEnAttente(niveau, e) {
  if (liberee == e) return false
  const maintenant = Date.now()
  tntRecentes = tntRecentes.filter(t => maintenant - t < TNT_FENETRE_MS)
  if (file.length == 0 && tntRecentes.length < TNT_MAX) {
    tntRecentes.push(maintenant)
    return false
  }
  const gardee = file.length < TNT_FILE
  if (gardee) file.push({ niveau: niveau, x: e.getX(), y: e.getY(), z: e.getZ(), meche: e.getFuse(), vitesse: e.getDeltaMovement(), auteur: e.getOwner() })
  noter(niveau, e, gardee ? 'mise en attente' : 'supprimee (file pleine)')
  return true
}

function libererTnt() {
  if (file.length == 0) return
  const maintenant = Date.now()
  tntRecentes = tntRecentes.filter(t => maintenant - t < TNT_FENETRE_MS)
  // Au plus 3 par tick : les vagues restent etalees.
  for (let essais = 0; essais < 3 && file.length > 0 && tntRecentes.length < TNT_MAX; essais++) liberer(file.shift(), maintenant)
}

function liberer(t, maintenant) {
  if (!t.niveau.isLoaded($Position.containing(t.x, t.y, t.z))) { // zone dechargee : elle attend qu'un joueur revienne
    file.push(t)
    return
  }
  const tnt = new $Tnt(t.niveau, t.x, t.y, t.z, t.auteur)
  tnt.setFuse(t.meche)
  tnt.setDeltaMovement(t.vitesse)
  tntRecentes.push(maintenant)
  liberee = tnt
  t.niveau.addFreshEntity(tnt)
  liberee = null
}

function posable(e) {
  return e instanceof $Wagonnet || e instanceof $Bateau || e instanceof $PorteArmure
}

// Retient ce que le joueur tient : si l'entite de ce clic est refusee, l'objet lui revient.
function retenir(event) {
  const joueur = event.getEntity()
  if (event.getLevel().isClientSide()) return
  const pile = event.getItemStack()
  clic = pile.isEmpty() ? null : { joueur: joueur, main: event.getHand(), pile: pile.copy() }
}

function refuser(niveau, e) {
  const objet = e.getPickResult()
  if (objet == null || objet.isEmpty()) return
  if (clic != null && clic.pile.getItem() == objet.getItem()) aRendre.push(clic)
  else aPoser.push({ niveau: niveau, x: e.getX(), y: e.getY(), z: e.getZ(), objet: objet })
}

// KubeJS refuse un const redeclare dans une boucle : chaque tour est une fonction.
function rendreAuJoueur(c) {
  const tenue = c.joueur.getItemInHand(c.main)
  // Rendu seulement si le clic a vraiment consomme un objet (pas en creatif).
  if (tenue.isEmpty() && c.pile.getCount() == 1) c.joueur.setItemInHand(c.main, c.pile)
  else if (tenue.getItem() == c.pile.getItem() && tenue.getCount() == c.pile.getCount() - 1) tenue.grow(1)
  c.joueur.displayClientMessage($Texte.literal('Trop d\'objets de ce type dans ce chunk : pose refusée, rien n\'est perdu.').withStyle('red'), true)
  c.joueur.inventoryMenu.broadcastFullState()
}

function rendre() {
  const joueurs = aRendre, sol = aPoser
  aRendre = []
  aPoser = []
  joueurs.forEach(rendreAuJoueur)
  sol.forEach(p => p.niveau.addFreshEntity(new $Objet(p.niveau, p.x, p.y, p.z, p.objet)))
}

function prudent(action) { // une erreur ici ne doit jamais remonter dans le jeu : elle ferait planter le serveur
  return event => {
    try {
      action(event)
    } catch (erreur) {
      if (!erreurNotee) console.error('[skyward] anti-crash en panne : ' + erreur)
      erreurNotee = true
    }
  }
}

ForgeEvents.onEvent('net.minecraftforge.event.entity.EntityJoinLevelEvent', prudent(event => {
  const niveau = event.getLevel(), e = event.getEntity()
  if (niveau.isClientSide()) return
  if (e instanceof $Tnt) {
    if (tntEnAttente(niveau, e)) event.setCanceled(true)
    return
  }
  const bloquee = trop(niveau, e, event.loadedFromDisk())
  if (bloquee) {
    event.setCanceled(true)
    noter(niveau, e, 'bloque')
  }
  if (!posable(e)) return
  if (bloquee && !event.loadedFromDisk()) refuser(niveau, e)
  clic = null // un clic ne pose qu'une entite
}))
ForgeEvents.onEvent('net.minecraftforge.event.entity.player.PlayerInteractEvent$RightClickBlock', prudent(retenir))
ForgeEvents.onEvent('net.minecraftforge.event.entity.player.PlayerInteractEvent$RightClickItem', prudent(retenir))
ForgeEvents.onEvent('net.minecraftforge.event.TickEvent$ServerTickEvent', prudent(event => {
  clic = null
  if (String(event.phase) != 'END') return
  if (aRendre.length > 0 || aPoser.length > 0) rendre()
  libererTnt()
}))
// Arret du serveur : la TNT encore en attente redevient un bloc.
ForgeEvents.onEvent('net.minecraftforge.event.server.ServerStoppingEvent', prudent(event => {
  file.forEach(t => {
    const ici = $Position.containing(t.x, t.y, t.z)
    if (t.niveau.isEmptyBlock(ici)) t.niveau.setBlockAndUpdate(ici, $Blocs.TNT.defaultBlockState())
  })
  file = []
}))

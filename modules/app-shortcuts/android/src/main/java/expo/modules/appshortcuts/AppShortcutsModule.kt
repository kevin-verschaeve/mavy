package expo.modules.appshortcuts

import android.content.Context
import android.content.Intent
import android.content.pm.ShortcutInfo
import android.content.pm.ShortcutManager
import android.graphics.drawable.Icon
import android.net.Uri
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

class ShortcutItem : Record {
  @Field val id: String = ""
  @Field val title: String = ""
  @Field val uri: String = ""
}

/**
 * Raccourcis dynamiques Android : le menu qui s'ouvre sur un appui long de
 * l'icône de l'app. Chaque raccourci ouvre l'app sur un lien profond, que la
 * partie JS traite comme n'importe quel lien entrant.
 */
class AppShortcutsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("AppShortcuts")

    // Nombre de raccourcis que le lanceur affiche au plus (souvent 4 ou 5).
    Function("getMaxCount") {
      shortcutManager()?.maxShortcutCountPerActivity ?: 0
    }

    // Vrai quand Android a relancé l'app depuis les apps récentes : il rejoue
    // alors l'intent d'origine, qu'il ne faut pas traiter une seconde fois.
    Function("isLaunchedFromHistory") {
      val flags = appContext.currentActivity?.intent?.flags ?: 0
      (flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0
    }

    // Remplace l'ensemble des raccourcis dynamiques. Un raccourci épinglé sur
    // l'écran d'accueil reste en place et fonctionnel s'il disparaît de la liste.
    Function("setShortcuts") { items: List<ShortcutItem> ->
      val manager = shortcutManager() ?: return@Function false
      val shortcuts = items.mapIndexed { index, item -> buildShortcut(item, index) }
      try {
        manager.setDynamicShortcuts(shortcuts)
      } catch (e: IllegalStateException) {
        // Limite d'appels atteinte en arrière-plan : on réessaiera au prochain rafraîchissement
        false
      }
    }
  }

  private val context: Context
    get() = requireNotNull(appContext.reactContext) { "React context indisponible" }

  private fun shortcutManager(): ShortcutManager? {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N_MR1) return null
    return context.getSystemService(ShortcutManager::class.java)
  }

  private fun buildShortcut(item: ShortcutItem, rank: Int): ShortcutInfo {
    // Lien profond adressé explicitement à l'activité principale de l'app
    val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(item.uri)).apply {
      launchIntent?.component?.let { component = it }
      `package` = context.packageName
    }
    return ShortcutInfo.Builder(context, item.id)
      .setShortLabel(item.title)
      .setLongLabel(item.title)
      .setRank(rank)
      .setIcon(Icon.createWithResource(context, R.drawable.app_shortcut_favorite))
      .setIntent(intent)
      .build()
  }
}

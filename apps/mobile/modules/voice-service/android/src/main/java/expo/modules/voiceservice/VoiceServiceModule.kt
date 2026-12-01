package expo.modules.voiceservice

import android.content.Intent
import androidx.core.content.ContextCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** JS'ten sesli oda bildirimini (ön plan hizmeti) açıp kapatır. */
class VoiceServiceModule : Module() {
  private val context
    get() = requireNotNull(appContext.reactContext) { "React context yok" }

  override fun definition() = ModuleDefinition {
    Name("VoiceService")

    Function("start") { title: String, text: String ->
      val intent = Intent(context, VoiceForegroundService::class.java)
        .putExtra(VoiceForegroundService.EXTRA_TITLE, title)
        .putExtra(VoiceForegroundService.EXTRA_TEXT, text)
      ContextCompat.startForegroundService(context, intent)
    }

    Function("stop") {
      context.stopService(Intent(context, VoiceForegroundService::class.java))
    }
  }
}

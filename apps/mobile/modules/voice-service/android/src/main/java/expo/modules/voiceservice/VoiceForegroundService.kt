package expo.modules.voiceservice

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat

/**
 * Sesli oda açıkken çalışan ön plan hizmeti. Android, arka plandaki uygulamaların mikrofonunu
 * keser; görünür bir bildirimle "mikrofon" türünde hizmet çalıştırmak bunu engeller.
 */
class VoiceForegroundService : Service() {
  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val title = intent?.getStringExtra(EXTRA_TITLE) ?: "Sesli oda"
    val text = intent?.getStringExtra(EXTRA_TEXT) ?: ""
    ensureChannel()
    val type =
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
      else 0
    try {
      ServiceCompat.startForeground(this, NOTIFICATION_ID, buildNotification(title, text), type)
    } catch (e: Exception) {
      // Mikrofon izni yoksa ya da uygulama arka plandaysa Android reddeder: sessizce dur.
      stopSelf()
    }
    return START_NOT_STICKY
  }

  // Kullanıcı uygulamayı son uygulamalardan kaydırıp kapatırsa bildirim kalmasın.
  override fun onTaskRemoved(rootIntent: Intent?) {
    stopSelf()
  }

  private fun buildNotification(title: String, text: String): Notification {
    val launch = packageManager.getLaunchIntentForPackage(packageName)
    val tap = launch?.let {
      PendingIntent.getActivity(this, 0, it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    }
    return NotificationCompat.Builder(this, CHANNEL_ID)
      .setContentTitle(title)
      .setContentText(text)
      .setSmallIcon(android.R.drawable.ic_btn_speak_now)
      .setOngoing(true)
      .setSilent(true)
      .setCategory(NotificationCompat.CATEGORY_SERVICE)
      .setContentIntent(tap)
      .build()
  }

  private fun ensureChannel() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val nm = getSystemService(NotificationManager::class.java)
    if (nm.getNotificationChannel(CHANNEL_ID) != null) return
    nm.createNotificationChannel(
      NotificationChannel(CHANNEL_ID, "Sesli oda", NotificationManager.IMPORTANCE_LOW)
    )
  }

  companion object {
    const val EXTRA_TITLE = "title"
    const val EXTRA_TEXT = "text"
    private const val CHANNEL_ID = "voice-room"
    private const val NOTIFICATION_ID = 4711
  }
}

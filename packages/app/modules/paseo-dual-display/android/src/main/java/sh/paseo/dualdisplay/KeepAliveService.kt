package sh.paseo.dualdisplay

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.IBinder
import android.util.Log

/**
 * Keeps the app process out of the cached bucket while it is in the background, so the JS runtime
 * keeps running and the WebSocket to the daemon stays up (P2-17).
 *
 * The service is a plain foreground service, not a JS headless task: the connection lives in the
 * already-running JS runtime, and the only thing that ever stopped it was the OS freezing the
 * process. There is no JS work to schedule here.
 *
 * Started and stopped from JS, which owns the decision (see `src/dual-screen/keep-alive.ts`); the
 * service itself holds no state and does nothing on repeated starts.
 */
class KeepAliveService : Service() {
  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    Log.i(LOG_TAG, "keep alive service created")
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    ensureChannel(this)
    startForeground(NOTIFICATION_ID, buildNotification(this))
    Log.i(LOG_TAG, "keep alive foreground startId=$startId")
    // Nothing here is worth resurrecting without the app: a restarted service would show the
    // notification with no JS runtime behind it.
    return START_NOT_STICKY
  }

  override fun onDestroy() {
    Log.i(LOG_TAG, "keep alive service destroyed")
    super.onDestroy()
  }

  companion object {
    /** Same tag as the rest of the Thor native code, so one grep finds the whole lifecycle. */
    private const val LOG_TAG = "PaseoDual"
    private const val CHANNEL_ID = "paseo_connection"
    private const val NOTIFICATION_ID = 0x1701
    /** Drawable the notification plugin generates from `assets/images/notification-icon.png`. */
    private const val APP_NOTIFICATION_ICON = "notification_icon"

    /**
     * Starts the service and reports whether the start was accepted. Throws nothing: a
     * `startForegroundService` from a context Android no longer considers foreground is refused
     * with an exception, and JS retries on the next background transition.
     */
    fun start(context: Context): Boolean =
      try {
        ensureChannel(context)
        context.startForegroundService(Intent(context, KeepAliveService::class.java))
        Log.i(LOG_TAG, "keep alive start requested")
        true
      } catch (error: RuntimeException) {
        // ForegroundServiceStartNotAllowedException is a RuntimeException; anything else here means
        // the service could not be created at all.
        Log.w(LOG_TAG, "keep alive start failed", error)
        false
      }

    fun stop(context: Context) {
      Log.i(LOG_TAG, "keep alive stop requested")
      context.stopService(Intent(context, KeepAliveService::class.java))
    }

    private fun ensureChannel(context: Context) {
      val manager = context.getSystemService(NotificationManager::class.java) ?: return
      if (manager.getNotificationChannel(CHANNEL_ID) != null) return
      // Low importance: the notification is a standing fact, not an alert. No sound, no heads-up.
      val channel = NotificationChannel(CHANNEL_ID, channelName(context), NotificationManager.IMPORTANCE_LOW)
      channel.setShowBadge(false)
      manager.createNotificationChannel(channel)
    }

    private fun buildNotification(context: Context): Notification {
      val builder =
        Notification.Builder(context, CHANNEL_ID)
          .setSmallIcon(smallIcon(context))
          .setContentTitle(context.getApplicationInfo().loadLabel(context.packageManager))
          .setContentText(context.getString(R.string.paseo_dual_keep_alive_connected))
          .setOngoing(true)
          .setShowWhen(false)
          .setCategory(Notification.CATEGORY_SERVICE)
      launchIntent(context)?.let(builder::setContentIntent)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        // Without this the system may hold the notification back for ten seconds, which is exactly
        // the window in which the app is being backgrounded.
        builder.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE)
      }
      return builder.build()
    }

    private fun launchIntent(context: Context): PendingIntent? {
      val intent =
        context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return null
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      // FLAG_IMMUTABLE is required from API 31 and harmless below it.
      return PendingIntent.getActivity(
        context,
        0,
        intent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
    }

    /**
     * The notification plugin's icon lives in the app module, which a library module cannot name at
     * compile time, so it is resolved by name and falls back to a system icon.
     */
    private fun smallIcon(context: Context): Int {
      val resolved =
        context.resources.getIdentifier(APP_NOTIFICATION_ICON, "drawable", context.packageName)
      return if (resolved != 0) resolved else android.R.drawable.stat_notify_sync
    }

    private fun channelName(context: Context): CharSequence =
      context.getString(R.string.paseo_dual_keep_alive_channel)
  }
}

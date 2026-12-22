package app.enso.device

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import java.time.LocalTime
import java.time.ZonedDateTime

private const val PREFERENCES = "enso.reminder"
private const val MINUTES = "minutes"
private const val CHANNEL = "reminder"
private const val NOTIFICATION_ID = 1
internal const val ACTION_REMIND = "app.enso.device.REMIND"

/**
 * R1: one gentle reminder a day. It makes no sound, leaves no badge, and says nothing
 * about what is in the journal. Android may be some minutes late with it to save
 * battery; being exact would need a permission that isn't worth asking for.
 */
object Reminder {
  fun set(context: Context, minutes: Int?) {
    val preferences = context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)
    if (minutes == null) {
      preferences.edit().remove(MINUTES).apply()
      alarms(context).cancel(alarm(context))
      context.getSystemService(NotificationManager::class.java).cancel(NOTIFICATION_ID)
      return
    }
    require(minutes in 0 until 24 * 60) { "a day has no minute $minutes" }
    preferences.edit().putInt(MINUTES, minutes).apply()
    scheduleNext(context)
  }

  /** Also after a restart, an update or a change of clock, all of which lose or shift alarms. */
  fun scheduleNext(context: Context) {
    val minutes = minutes(context) ?: return
    alarms(context).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next(ZonedDateTime.now(), minutes), alarm(context))
  }

  fun show(context: Context) {
    if (minutes(context) == null) return
    val notifications = context.getSystemService(NotificationManager::class.java)
    notifications.createNotificationChannel(
      NotificationChannel(CHANNEL, "daily reminder", NotificationManager.IMPORTANCE_LOW).apply { setShowBadge(false) },
    )
    val open = context.packageManager.getLaunchIntentForPackage(context.packageName)?.let {
      PendingIntent.getActivity(context, 0, it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    }
    notifications.notify(
      NOTIFICATION_ID,
      Notification.Builder(context, CHANNEL)
        .setSmallIcon(R.drawable.enso_reminder)
        .setContentTitle("a quiet moment to write?")
        .setContentText("one line is enough.")
        .setContentIntent(open)
        .setAutoCancel(true)
        .build(),
    )
  }

  private fun minutes(context: Context): Int? =
    context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE).getInt(MINUTES, -1).takeIf { it >= 0 }

  private fun alarms(context: Context) = context.getSystemService(AlarmManager::class.java)

  private fun alarm(context: Context): PendingIntent =
    PendingIntent.getBroadcast(
      context,
      0,
      Intent(context, ReminderReceiver::class.java).setAction(ACTION_REMIND),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
}

/** The next time the clock reads this, as the phone's time zone has it. */
internal fun next(now: ZonedDateTime, minutes: Int): Long {
  val time = LocalTime.of(minutes / 60, minutes % 60)
  val today = now.toLocalDate().atTime(time).atZone(now.zone)
  val next = if (today.isAfter(now)) today else now.toLocalDate().plusDays(1).atTime(time).atZone(now.zone)
  return next.toInstant().toEpochMilli()
}

class ReminderReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action == ACTION_REMIND) Reminder.show(context)
    Reminder.scheduleNext(context)
  }
}

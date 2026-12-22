package app.enso.device

import android.app.AlarmManager
import android.app.Application
import android.app.Notification
import android.app.NotificationManager
import android.content.Intent
import android.os.Looper
import androidx.test.core.app.ApplicationProvider
import java.time.ZonedDateTime
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [29, 35])
class ReminderTest {
  private val app = ApplicationProvider.getApplicationContext<Application>()
  private val alarms = shadowOf(app.getSystemService(AlarmManager::class.java))
  private val notifications = shadowOf(app.getSystemService(NotificationManager::class.java))

  private fun nextAfter(now: String, minutes: Int) =
    ZonedDateTime.ofInstant(java.time.Instant.ofEpochMilli(next(ZonedDateTime.parse(now), minutes)), ZonedDateTime.parse(now).zone).toString()
  private fun receive(action: String) {
    ReminderReceiver().onReceive(app, Intent(action))
    shadowOf(Looper.getMainLooper()).idle()
  }

  @Test
  fun comesTodayIfItCanOtherwiseTomorrow() {
    assertEquals("2026-12-22T21:00+07:00[Asia/Jakarta]", nextAfter("2026-12-22T20:59:59+07:00[Asia/Jakarta]", 21 * 60))
    assertEquals("2026-12-23T21:00+07:00[Asia/Jakarta]", nextAfter("2026-12-22T21:00:00+07:00[Asia/Jakarta]", 21 * 60))
    assertEquals("2027-01-01T00:05+07:00[Asia/Jakarta]", nextAfter("2026-12-31T23:00:00+07:00[Asia/Jakarta]", 5))
  }

  @Test
  fun keepsToTheClockWhenSummerTimeStarts() {
    assertEquals("2026-03-29T21:00+02:00[Europe/Berlin]", nextAfter("2026-03-28T22:00:00+01:00[Europe/Berlin]", 21 * 60))
  }

  @Test
  fun hasOneAlarmHoweverOftenItIsSetAndNoneOnceOff() {
    Reminder.set(app, 600)
    Reminder.set(app, 1260)
    assertEquals(1, alarms.scheduledAlarms.size)
    Reminder.set(app, null)
    assertEquals(0, alarms.scheduledAlarms.size)
    receive(Intent.ACTION_BOOT_COMPLETED)
    assertEquals(0, alarms.scheduledAlarms.size)
  }

  @Test
  fun returnsAfterARestartWithoutShowingAnything() {
    Reminder.set(app, 600)
    alarms.scheduledAlarms.clear()
    receive(Intent.ACTION_BOOT_COMPLETED)
    assertEquals(1, alarms.scheduledAlarms.size)
    assertEquals(0, notifications.size())
  }

  @Test
  fun showsOneQuietNoteAndSetsTheNext() {
    Reminder.set(app, 600)
    receive(ACTION_REMIND)
    receive(ACTION_REMIND)
    val shown = notifications.allNotifications.single()
    assertEquals("a quiet moment to write?", shown.extras.getCharSequence(Notification.EXTRA_TITLE))
    val channel = app.getSystemService(NotificationManager::class.java).getNotificationChannel(shown.channelId)
    assertEquals(NotificationManager.IMPORTANCE_LOW, channel.importance)
    assertTrue(!channel.canShowBadge())
    assertEquals(1, alarms.scheduledAlarms.size)
  }

  @Test
  fun anAlarmThatWasUnderWayWhenTurnedOffShowsNothing() {
    Reminder.set(app, 600)
    Reminder.set(app, null)
    receive(ACTION_REMIND)
    assertEquals(0, notifications.size())
    assertNull(alarms.peekNextScheduledAlarm())
  }

  @Test
  fun refusesATimeThatDoesNotExist() {
    assertThrows(IllegalArgumentException::class.java) { Reminder.set(app, 1440) }
  }
}
